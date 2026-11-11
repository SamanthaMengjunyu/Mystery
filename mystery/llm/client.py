"""OpenAI 兼容 HTTP 客户端；不预设地址、Key 或模型。"""
import http.client
import json
import urllib.request
import urllib.error

from .messages import _mk_messages


def _http_error(error, api_key):
    detail = error.read().decode("utf-8", "ignore").replace(api_key, "[已隐藏]")[:200]
    return RuntimeError(f"LLM 接口错误 HTTP {error.code}：{detail}")


def _content(body):
    try:
        content = body["choices"][0]["message"]["content"]
        if not isinstance(content, str) or not content.strip():
            raise ValueError("未返回有效文本，请检查模型是否支持文本对话")
        return content.strip()
    except (TypeError, KeyError, IndexError, ValueError) as error:
        raise RuntimeError(f"LLM 返回解析失败：{error}") from error

def _chat_openai(api_base, api_key, model, messages, timeout):
    """OpenAI 兼容 /chat/completions（LLM / DeepSeek），非流式。"""
    url = api_base.rstrip("/") + "/chat/completions"
    payload = {
        "model": model,
        "messages": messages,
        "temperature": 0.7, "stream": False,
    }
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers={
        "Content-Type": "application/json",
        "Authorization": "Bearer " + api_key,
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        return _content(body)
    except urllib.error.HTTPError as e:
        raise _http_error(e, api_key) from e
    except urllib.error.URLError as e:
        raise RuntimeError(f"无法连接 LLM（{api_base}）：{e}")
    except (ValueError, KeyError, IndexError) as e:
        raise RuntimeError(f"LLM 返回解析失败：{e}")
    except (http.client.HTTPException, OSError) as e:
        raise RuntimeError(f"LLM 请求中断或超时：{e}") from e


def list_models(api_base, api_key, timeout=15):
    """拉取某厂商的可用模型 id 列表（OpenAI 兼容 /models）。供后台下拉框用。"""
    url = api_base.rstrip("/") + "/models"
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + api_key})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise _http_error(e, api_key) from e
    except urllib.error.URLError as e:
        raise RuntimeError(f"无法连接 {api_base}：{e}")
    except (ValueError, KeyError) as e:
        raise RuntimeError(f"返回解析失败：{e}")
    except (http.client.HTTPException, OSError) as e:
        raise RuntimeError(f"读取模型中断或超时：{e}") from e
    if not isinstance(body, dict) or not isinstance(body.get("data"), list):
        raise RuntimeError("模型列表格式不正确；请检查 API 根地址是否需要包含 /v1")
    return [m["id"] for m in body["data"] if isinstance(m, dict) and isinstance(m.get("id"), str) and m["id"]]


def ping_model(api_base, api_key, model, timeout=30):
    """用极短 prompt 试调一次，验证厂商+模型可用。返回回包文本片段。"""
    return _chat_openai(api_base, api_key, model,
                        _mk_messages("你是测试助手。", "回复两个字：可用"), timeout)


def _stream_openai(api_base, api_key, model, messages, timeout, usage_out=None):
    """OpenAI 兼容流式（LLM / DeepSeek），逐块 yield 文本增量。

    messages 为完整的 OpenAI 消息数组（含 system / 多轮 user-assistant），
    既用于单轮解读，也用于追问对话的多轮上下文。

    传入可变字典 usage_out 时，开启 stream_options.include_usage，把服务端在末尾
    返回的真实 token 用量（prompt/completion/total）写回该字典，供上层记账。
    """
    url = api_base.rstrip("/") + "/chat/completions"
    payload = {
        "model": model,
        "messages": messages,
        "temperature": 0.7, "stream": True,
    }
    if usage_out is not None:
        # 末尾追加一个 choices 为空、仅含 usage 的块
        payload["stream_options"] = {"include_usage": True}
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers={
        "Content-Type": "application/json", "Authorization": "Bearer " + api_key})
    try:
        resp = urllib.request.urlopen(req, timeout=timeout)
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "ignore").replace(api_key, "[已隐藏]")
        if usage_out is not None and e.code in (400, 422) and any(term in detail.lower() for term in ("stream_options", "include_usage")):
            # 部分兼容服务支持 SSE，但不支持用量选项；仅为明确的参数拒绝重试。
            yield from _stream_openai(api_base, api_key, model, messages, timeout)
            return
        raise RuntimeError(f"LLM 接口错误 HTTP {e.code}：{detail[:200]}") from e
    except urllib.error.URLError as e:
        raise RuntimeError(f"无法连接 LLM（{api_base}）：{e}")
    except (http.client.HTTPException, OSError) as e:
        raise RuntimeError(f"LLM 连接中断或超时：{e}") from e
    # 连接建立后逐行读取。网络不稳时，读取过程中可能出现连接被重置、读超时、
    # 不完整分块等错误（socket.timeout/ConnectionResetError 属 OSError、
    # IncompleteRead 属 http.client.HTTPException），这些都不是 RuntimeError，
    # 若不在此捕获就会以原始异常掐断 SSE 流 → 前端直接报 network error。
    # 统一转成带可读信息的 RuntimeError，让上层（退避重试 / 干净的 error 事件）接管。
    emitted = False
    finished = False
    try:
        for raw in resp:
            line = raw.decode("utf-8", "ignore").strip()
            if not line.startswith("data:"):
                continue
            chunk = line[5:].strip()
            if chunk == "[DONE]":
                finished = True
                break
            try:
                obj = json.loads(chunk)
            except ValueError:
                continue
            if not isinstance(obj, dict):
                continue
            if obj.get("error"):
                detail = str(obj["error"]).replace(api_key, "[已隐藏]")[:200]
                raise RuntimeError(f"LLM 流式接口错误：{detail}")
            # include_usage 模式：末尾块 choices 为空、带 usage
            if usage_out is not None and isinstance(obj.get("usage"), dict):
                u = obj["usage"]
                usage_out["prompt_tokens"] = u.get("prompt_tokens", 0)
                usage_out["completion_tokens"] = u.get("completion_tokens", 0)
                usage_out["total_tokens"] = u.get("total_tokens", 0)
            try:
                choice = obj["choices"][0]
                reason = choice.get("finish_reason")
                if reason in ("length", "content_filter"):
                    raise RuntimeError("AI 输出因长度限制或内容过滤被截断，请调整服务配置后重试")
                finished = finished or bool(reason)
                delta = choice["delta"].get("content")
            except (KeyError, IndexError, TypeError, AttributeError):
                continue
            if isinstance(delta, str) and delta:
                emitted = emitted or bool(delta.strip())
                yield delta
        if not emitted:
            raise RuntimeError("AI 未返回有效文本；请检查模型、额度及流式接口配置")
        if not finished:
            raise RuntimeError("AI 流式响应提前结束，内容可能不完整，请重试")
    except (urllib.error.URLError, http.client.HTTPException, OSError) as e:
        raise RuntimeError(f"流式读取中断（网络不稳定）：{e}")
    finally:
        try:
            resp.close()
        except OSError:
            pass
