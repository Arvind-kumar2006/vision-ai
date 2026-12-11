"""Gemini demo mode: no network; the Gemini call and the existing reader are mocked."""
import os
import unittest
from unittest import mock

import numpy as np

from model.prescription import pipeline as rx_pipeline
from model.prescription import vision as rx_vision
from model.prescription_fallBack import client, engine
from model.prescription_fallBack.pipeline import GeminiPrescriptionPipeline, GeminiReader

IMG = np.full((400, 300, 3), 255, np.uint8)
ROWS = [{"text": "Tab Pan D"}]
CROP = (IMG[100:300], (0, 100, 300, 300))


class EngineTests(unittest.TestCase):
    def test_engine_choice(self):
        with mock.patch.dict(os.environ, {"PRESCRIPTION_ENGINE": "ocr", "GEMINI_API_KEY": "k"}):
            self.assertEqual(engine(), "ocr")
        with mock.patch.dict(os.environ, {"PRESCRIPTION_ENGINE": "", "GEMINI_API_KEY": "k"}):
            self.assertEqual(engine(), "gemini")
        with mock.patch.dict(os.environ, {"PRESCRIPTION_ENGINE": "", "GEMINI_API_KEY": ""}):
            self.assertEqual(engine(), "ocr")


class ReaderTests(unittest.TestCase):
    def test_gemini_reply_is_parsed(self):
        reply = {"medicines": [{"name": "Pan D", "strength": "40", "form": "tablet", "dose": "1-0-0",
                                "duration": None, "line": "Tab Pan D 40 1-0-0", "legible": True}],
                 "_meta": {"vlm_provider": "Gemini", "vlm_model": "gemini-2.5-flash"}}
        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": "k"}), \
                mock.patch.object(rx_vision, "medicine_crop", return_value=CROP), \
                mock.patch.object(client, "read_image", return_value=reply):
            out = GeminiReader.read_medicines(IMG, ROWS)
        self.assertTrue(out["ok"])
        self.assertEqual(out["provider"], "Gemini")
        self.assertEqual(out["medicines"][0]["name"], "Pan D")

    def test_falls_back_to_existing_reader(self):
        fallback = {"ok": True, "medicines": [], "provider": "Groq", "model": "x"}
        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": "k"}), \
                mock.patch.object(rx_vision, "medicine_crop", return_value=CROP), \
                mock.patch.object(client, "read_image", side_effect=client.GeminiError("HTTP 500")), \
                mock.patch.object(rx_vision, "read_medicines", return_value=fallback) as old:
            self.assertEqual(GeminiReader.read_medicines(IMG, ROWS)["provider"], "Groq")
        old.assert_called_once()
        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": ""}), \
                mock.patch.object(rx_vision, "read_medicines", return_value=fallback) as old:
            GeminiReader.read_medicines(IMG, ROWS)
        old.assert_called_once()

    def test_reply_json_with_code_fence(self):
        self.assertEqual(client._json_of('```json\n{"medicines": []}\n```'), {"medicines": []})


class PipelineSwapTests(unittest.TestCase):
    def test_reader_is_swapped_during_run_and_restored(self):
        seen = []
        original = rx_pipeline.rx_vision
        with mock.patch.object(rx_pipeline.PrescriptionPipeline, "__init__", return_value=None), \
                mock.patch.object(rx_pipeline.PrescriptionPipeline, "run",
                                  side_effect=lambda self, img: seen.append(rx_pipeline.rx_vision) or "ok",
                                  autospec=True):
            self.assertEqual(GeminiPrescriptionPipeline().run(IMG), "ok")
        self.assertIsInstance(seen[0], GeminiReader)
        self.assertIs(rx_pipeline.rx_vision, original)


if __name__ == "__main__":
    unittest.main()
