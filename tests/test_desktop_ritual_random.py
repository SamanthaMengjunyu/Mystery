"""Timing of random draws, interaction binding and retry safety at the UI boundary."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import secrets
from unittest.mock import patch

from desktop.backend import Backend
from mystery.randomness import DrawRandom


class RitualRandomTest(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.backend = Backend(Path(self.tmp.name))

    def inputs(self, module="liuyao", **values):
        return {"module": module, "datetime": "2026-10-26T14:30", **values}

    def events(self, x=.2):
        return [{"x": x, "y": .7, "t_ms": 123.5}, {"x": .8, "y": .3, "t_ms": 456.25}]

    def test_each_throw_samples_only_three_coins_and_retries_do_not_sample(self):
        original = DrawRandom.randbelow
        calls = []
        def sample(rng, upper):
            calls.append(upper)
            return original(rng, upper)
        with patch.object(DrawRandom, "randbelow", sample):
            session = self.backend.start_ritual(self.inputs())
            entry = self.backend.rituals[session["session"]]
            self.assertEqual(calls, [])
            self.assertIsNone(entry["result"])
            self.assertEqual(entry["tosses"], [])
            for step in range(1, 7):
                result = self.backend.ritual_step({**session, "step": step, "interaction": self.events()})
                self.assertEqual(len(result["tosses"]), step)
                self.assertEqual(calls, [2] * (step * 3))
                # Even changed/invalid retry evidence must return the committed throw.
                self.assertEqual(result, self.backend.ritual_step({**session, "step": step, "interaction": "retry"}))
                self.assertEqual(calls, [2] * (step * 3))
            saved = self.backend.finish_ritual(session)
            self.assertEqual(saved, self.backend.finish_ritual(session))
            self.assertTrue(self.backend.replay(saved["id"])["verified"])
            imported = self.backend.import_record({"record": saved})
            self.assertTrue(self.backend.replay(imported["id"])["verified"])
            self.assertEqual(calls, [2] * 18)
        self.assertEqual(len(saved["inputs"]["ritual_random"]["throws"]), 6)
        self.assertEqual(saved["result"]["random"]["interaction"]["event_count"], 12)
        self.assertNotIn("interaction", saved["inputs"])
        self.assertNotIn("t_ms", str(saved))

    def test_invalid_input_or_skipped_step_does_not_draw(self):
        with patch.object(DrawRandom, "randbelow", side_effect=AssertionError("unexpected sampling")):
            with self.assertRaises(ValueError): self.backend.start_ritual(self.inputs(category="invalid"))
            session = self.backend.start_ritual(self.inputs())
            for values in ({"step": 2}, {"step": True}, {"step": 1, "interaction": self.events() * 300},
                           {"step": 1, "interaction": [{"x": 2, "y": 0, "t_ms": 0}]}):
                with self.assertRaises(ValueError): self.backend.ritual_step({**session, **values})
            self.assertEqual(self.backend.rituals[session["session"]]["step"], 0)

    def test_legacy_seed_stream_and_manual_input_stay_compatible(self):
        expected = self.backend.calculate(self.inputs(seed=42), persist=False)
        session = self.backend.start_ritual(self.inputs(seed=42))
        for step in range(1, 7):
            result = self.backend.ritual_step({**session, "step": step, "interaction": self.events()})
            self.assertEqual(result["tosses"], expected["replay"]["tosses"][:step])
        self.assertEqual(self.backend.finish_ritual(session)["result"], expected)
        with patch.object(DrawRandom, "randbelow", side_effect=AssertionError("manual must not sample")):
            session = self.backend.start_ritual(self.inputs(method="manual", tosses=[6, 7, 8, 9, 7, 8]))
            for step in range(1, 7): self.backend.ritual_step({**session, "step": step})
            self.assertEqual(self.backend.finish_ritual(session)["result"]["random"]["source"], "manual")

    def test_throw_evidence_binds_current_gesture_and_round_location(self):
        location = {"schema": "location-input-v1", "source": "device", "commitment": "a" * 64}
        summaries = []
        os_bytes = secrets.token_bytes
        with patch("mystery.randomness.secrets.token_bytes", side_effect=lambda n: b"k" * 32 if n == 32 else os_bytes(n)):
            for x in (.1, .9):
                session = self.backend.start_ritual(self.inputs(random_location=location))
                for step in range(1, 7):
                    self.backend.ritual_step({**session, "step": step, "interaction": self.events(x)})
                saved = self.backend.finish_ritual(session)
                summaries.append(saved["result"]["random"]["interaction"])
                self.assertEqual(summaries[-1]["location_source"], "device")
                self.assertTrue(self.backend.replay(saved["id"])["verified"])
                self.assertEqual(len({t["random"]["interaction"]["context_sha256"] for t in saved["inputs"]["ritual_random"]["throws"]}), 6)
        self.assertNotEqual(summaries[0]["events_sha256"], summaries[1]["events_sha256"])

    def test_shuffle_request_retries_and_concurrent_calls_fix_one_deck(self):
        for module in ("tarot", "lenormand"):
            p = self.inputs(module, shuffle_request=("a" if module == "tarot" else "b") * 32, interaction=self.events())
            engine = __import__("mystery." + module, fromlist=["prepare_shuffle"])
            with patch.object(engine, "prepare_shuffle", wraps=engine.prepare_shuffle) as prepare:
                with ThreadPoolExecutor(max_workers=4) as pool:
                    results = list(pool.map(lambda _: self.backend.shuffle(p), range(4)))
                self.assertTrue(all(r == results[0] for r in results))
                self.assertEqual(set(results[0]), {"session", "count"})
                self.assertEqual(prepare.call_count, 1)
                with self.assertRaises(ValueError): self.backend.shuffle({**p, "interaction": self.events(.8)})
                self.backend.cancel_ritual(results[0])
                with self.assertRaises(ValueError): self.backend.shuffle(p)
                self.assertEqual(prepare.call_count, 1)

    def test_shuffle_uses_final_gesture_and_consumed_request_cannot_reroll(self):
        for module in ("tarot", "lenormand"):
            decks = []
            for index, x in enumerate((.1, .9)):
                p = self.inputs(module, interaction=self.events(x), shuffle_request=str(index) * 32)
                # Fresh backend per module, but fixed OS stream isolates the gesture's effect.
                with patch("mystery.randomness.secrets.token_bytes", return_value=b"s" * 32):
                    session = self.backend.shuffle(p)
                decks.append(list(self.backend.sessions[session["session"]][1]["card_ids"]))
                record = self.backend.calculate({**p, **session, "picks": [0, 1, 2]})
                self.assertTrue(self.backend.replay(record["id"])["verified"])
                with self.assertRaises(ValueError): self.backend.shuffle(p)
            self.assertNotEqual(decks[0], decks[1])
            self.backend = Backend(Path(self.tmp.name) / module)

    def test_book_waits_for_opening_and_cancel_does_not_draw(self):
        with patch.object(DrawRandom, "randbelow", side_effect=AssertionError("too early")):
            session = self.backend.start_ritual(self.inputs("answers", interaction=self.events()))
            self.assertIsNone(self.backend.rituals[session["session"]]["result"])
            with self.assertRaises(ValueError):
                self.backend.ritual_step({**session, "step": 1, "interaction": self.events() * 257})
            self.assertIsNone(self.backend.rituals[session["session"]]["result"])
            self.backend.cancel_ritual(session)
        self.assertEqual(self.backend.records(), [])

    def test_book_opening_changes_draw_and_keeps_raw_trail_transient(self):
        from mystery.randomness import digest
        results = []
        # Fix the OS bytes so only the actual action differs between the two draws.
        os_bytes = secrets.token_bytes
        with patch("mystery.randomness.secrets.token_bytes", side_effect=lambda n: b"s" * 32 if n == 32 else os_bytes(n)):
            for x in (.1, .9):
                session = self.backend.start_ritual(self.inputs("answers", interaction=self.events(.5)))
                self.backend.ritual_step({**session, "step": 1, "interaction": self.events(x)})
                saved = self.backend.finish_ritual(session)
                results.append(saved["result"])
                evidence = saved["result"]["random"]["interaction"]
                self.assertEqual(evidence["events_sha256"], digest([[x, .7, 123.5], [.8, .3, 456.25]]))
                self.assertEqual(evidence["event_count"], 2)
                self.assertNotIn("t_ms", str(saved))
                self.assertTrue(self.backend.replay(saved["id"])["verified"])
                imported = self.backend.import_record({"record": saved})
                self.assertTrue(self.backend.replay(imported["id"])["verified"])
        self.assertNotEqual(results[0]["page"], results[1]["page"])

    def test_book_retry_and_concurrency_keep_one_committed_page(self):
        from mystery.answers import draw_answer
        session = self.backend.start_ritual(self.inputs("answers"))
        p = {**session, "step": 1, "interaction": self.events()}
        with patch("mystery.answers.draw_answer", wraps=draw_answer) as draw:
            with ThreadPoolExecutor(max_workers=4) as pool:
                results = list(pool.map(lambda _: self.backend.ritual_step(p), range(4)))
            self.assertTrue(all(result == results[0] for result in results))
            self.assertEqual(draw.call_count, 1)
            self.assertEqual(results[0], self.backend.ritual_step({**p, "interaction": "changed after lost response"}))
            self.assertEqual(draw.call_count, 1)
        saved = self.backend.finish_ritual(session)
        self.assertEqual(saved, self.backend.finish_ritual(session))
        self.assertEqual(len(self.backend.records()), 1)

    def test_book_fixed_seed_retains_previous_results(self):
        expected = self.backend.calculate(self.inputs("answers", seed=42), persist=False)
        session = self.backend.start_ritual(self.inputs("answers", seed=42, interaction=self.events(.1)))
        self.backend.ritual_step({**session, "step": 1, "interaction": self.events(.9)})
        self.assertEqual(self.backend.finish_ritual(session)["result"], expected)


if __name__ == "__main__":
    unittest.main()
