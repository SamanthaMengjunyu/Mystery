"""真实本地 HTTP 协议回归：成功、空流、上游错误、截断和导出上下文。"""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

from desktop.backend import Backend
from mystery.llm.client import _stream_openai, list_models, ping_model


class Provider(BaseHTTPRequestHandler):
    calls = []

    def log_message(self, *args):
        pass

    def reply(self, body, code=200, kind="application/json"):
        data = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.reply('{"wrong":[]}' if "malformed" in self.path else '{"data":[{"id":"full"},{"id":"lite"}]}')

    def do_POST(self):
        p = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.calls.append(p)
        model = p["model"]
        if model == "denied":
            return self.reply('{"error":"invalid secret-test-key"}', 401)
        if model == "no-usage" and "stream_options" in p:
            return self.reply('{"error":"unsupported stream_options"}', 400)
        if not p.get("stream"):
            if model == "chat-fails":
                return self.reply('{"error":"no available account"}', 500)
            return self.reply(json.dumps({"choices": [{"message": {"content": None if model == "empty" else "可用"}}]}))
        if model == "error":
            return self.reply('data: {"error":{"message":"quota exhausted secret-test-key"}}\n\ndata: [DONE]\n\n', kind="text/event-stream")
        if model == "json-response":
            return self.reply('{"choices":[{"message":{"content":"not SSE"}}]}')
        text = "" if model == "empty" else "测试解读"
        body = "data: " + json.dumps({"choices": [{"delta": {"content": text}}]}) + "\n\n"
        if model == "truncated":
            return self.reply(body, kind="text/event-stream")
        reason = "length" if model == "length" else "stop"
        body += "data: " + json.dumps({"choices": [{"delta": {}, "finish_reason": reason}]}) + "\n\n"
        body += 'data: {"choices":[],"usage":{"prompt_tokens":2,"completion_tokens":3,"total_tokens":5}}\n\ndata: [DONE]\n\n'
        self.reply(body, kind="text/event-stream")


class ApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Provider)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}/v1"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def stream(self, model, usage=None):
        return list(_stream_openai(self.base, "secret-test-key", model,
                                   [{"role": "user", "content": "可用"}], 5, usage))

    def test_real_http_models_ping_stream_and_usage(self):
        self.assertEqual(list_models(self.base, "secret-test-key"), ["full", "lite"])
        self.assertEqual(ping_model(self.base, "secret-test-key", "full"), "可用")
        usage = {}
        self.assertEqual(self.stream("full", usage), ["测试解读"])
        self.assertEqual(usage["total_tokens"], 5)

    def test_empty_error_json_and_truncated_stream_are_failures(self):
        for model in ("empty", "error", "json-response", "truncated", "length", "denied"):
            with self.subTest(model=model), self.assertRaises(RuntimeError) as caught:
                self.stream(model)
            self.assertNotIn("secret-test-key", str(caught.exception))
        with self.assertRaises(RuntimeError):
            ping_model(self.base, "secret-test-key", "empty")
        with self.assertRaises(RuntimeError):
            list_models(self.base + "/malformed", "secret-test-key")

    def test_only_rejected_usage_option_is_retried_without_option(self):
        before = len(Provider.calls)
        self.assertEqual(self.stream("no-usage", {}), ["测试解读"])
        self.assertEqual(len(Provider.calls) - before, 2)
        self.assertIn("stream_options", Provider.calls[-2])
        self.assertNotIn("stream_options", Provider.calls[-1])
        before = len(Provider.calls)
        with self.assertRaises(RuntimeError):
            self.stream("denied", {})
        self.assertEqual(len(Provider.calls) - before, 1)

    def wait(self, backend, job):
        end = time.monotonic() + 10
        while time.monotonic() < end:
            result = backend.poll(job)
            if result["done"]:
                return result["events"]
            time.sleep(.01)
        self.fail("AI job did not finish")

    def test_all_eight_exports_match_online_messages_and_followups(self):
        with tempfile.TemporaryDirectory() as folder:
            backend = Backend(Path(folder))
            config = dict(api_base=self.base, api_key="secret-test-key", model="full")
            for module in ("bazi", "astro", "ziwei", "jyotish", "liuyao", "meihua", "tarot", "lenormand"):
                with self.subTest(module=module):
                    p = dict(module=module, datetime="2000-08-16T04:00", first=34, second=43)
                    if module in ("tarot", "lenormand"):
                        p.update(backend.shuffle(p))
                    record = backend.calculate(p)
                    with patch("urllib.request.urlopen", side_effect=AssertionError("Export must remain offline")):
                        exported = backend.prompt({"id": record["id"]})
                    self.wait(backend, backend.start_ai({**config, "id": record["id"]}))
                    self.assertEqual(exported["messages"], Provider.calls[-1]["messages"])
                    self.assertEqual(backend.get(record["id"])["interpretation"], "测试解读")
                    query = dict(id=record["id"], question="请对照解释这两份结果", refs=[record["id"]])
                    exported = backend.prompt(query)
                    self.assertIn("对照记录1", exported["text"])
                    self.wait(backend, backend.start_ai({**config, **query}))
                    self.assertEqual(exported["messages"], Provider.calls[-1]["messages"])
                    query["question"] = "再继续回答"
                    exported = backend.prompt(query)
                    self.assertEqual(len(exported["messages"]), 4)
                    self.assertIn("已有 AI 回答", exported["text"])
                    self.assertNotIn(config["api_key"], exported["text"])
                    self.assertEqual(record["result"], backend.get(record["id"])["result"])

    def test_failure_preserves_partial_text_and_does_not_claim_success(self):
        with tempfile.TemporaryDirectory() as folder:
            backend = Backend(Path(folder))
            record = backend.calculate(dict(module="meihua", first=34, second=43))
            for model in ("empty", "truncated"):
                events = self.wait(backend, backend.start_ai(dict(id=record["id"], api_base=self.base,
                                                                 api_key="secret-test-key", model=model)))
                self.assertTrue(any(e["type"] == "error" for e in events))
            saved = backend.get(record["id"])
            self.assertTrue(saved["ai_incomplete"])
            self.assertEqual(saved["interpretation"], "测试解读")
            self.assertEqual(backend.dispatch("test-ai", dict(api_base=self.base, api_key="secret-test-key", model="full")),
                             dict(ok=True, model="full", chat=True, stream=True, errors={}))
            for query in (dict(refs=[record["id"]] * 5, question="对照"), dict(refs=[record["id"]])):
                with self.assertRaises(ValueError):
                    backend.prompt(dict(id=record["id"], **query))

    def test_connection_probe_distinguishes_provider_routes(self):
        with tempfile.TemporaryDirectory() as folder:
            backend = Backend(Path(folder))
            p = dict(api_base=self.base, api_key="secret-test-key", model="chat-fails")
            result = backend.dispatch("test-ai", p)
            self.assertTrue(result["ok"])
            self.assertFalse(result["chat"])
            self.assertTrue(result["stream"])
            self.assertIn("HTTP 500", result["errors"]["chat"])
            result = backend.dispatch("test-ai", dict(p, model="denied"))
            self.assertFalse(result["ok"])
            self.assertFalse(result["chat"])
            self.assertFalse(result["stream"])
            self.assertNotIn(p["api_key"], json.dumps(result))
            self.assertEqual(backend.preferences(), {})

