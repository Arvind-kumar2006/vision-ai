"""Read-aloud translation: the checks that keep numbers and medicine names intact. No network.
Run from backend/:  venv/bin/python -m unittest tests.test_speech_translate -v
"""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from model.common.llm import AIBusy  # noqa: E402
from model.common.translate import SpeechTranslator, check  # noqa: E402

EN = "Medicine 1: Paracetamol 500 mg. Dose: 1 tablet 2 times a day. Used for: fever."
KEEP = ["Paracetamol", "500 mg"]
HI = "दवा 1: Paracetamol 500 mg. खुराक: 1 गोली दिन में 2 बार। किसलिए: बुखार।"


class FakeLLM:
    available = True

    def __init__(self, text="", busy=False):
        self.text, self.busy, self.calls = text, busy, 0

    def complete(self, system, user, max_tokens=500, json_mode=False):
        self.calls += 1
        if self.busy:
            raise AIBusy([("groq", "429")])
        return {"text": json.dumps({"text": self.text}, ensure_ascii=False)}


class CheckTest(unittest.TestCase):
    def test_good_translation_passes(self):
        self.assertTrue(check(EN, HI, "hi", KEEP))

    def test_changed_number_fails(self):
        self.assertFalse(check(EN, HI.replace("2 बार", "3 बार"), "hi", KEEP))

    def test_dropped_number_fails(self):
        self.assertFalse(check(EN, HI.replace("1 गोली", "एक गोली"), "hi", KEEP))

    def test_devanagari_digits_count_as_numbers(self):
        self.assertTrue(check(EN, HI.replace("2 बार", "२ बार"), "hi", KEEP))

    def test_transliterated_name_fails(self):
        self.assertFalse(check(EN, HI.replace("Paracetamol", "पैरासिटामोल"), "hi", KEEP))

    def test_english_reply_fails(self):
        self.assertFalse(check(EN, EN, "hi", KEEP))

    def test_wrong_script_fails(self):
        self.assertFalse(check(EN, HI.replace("बुखार", "ಜ್ವರ"), "hi", KEEP))

    def test_unknown_language_fails(self):
        self.assertFalse(check(EN, HI, "ta", KEEP))


class TranslatorTest(unittest.TestCase):
    def test_returns_checked_translation_and_caches(self):
        llm = FakeLLM(HI)
        t = SpeechTranslator(llm)
        self.assertEqual(t.translate(EN, "hi", KEEP), HI)
        self.assertEqual(t.translate(EN, "hi", KEEP), HI)
        self.assertEqual(llm.calls, 1)

    def test_bad_translation_gives_none(self):
        self.assertIsNone(SpeechTranslator(FakeLLM(HI.replace("500", "50"))).translate(EN, "hi", KEEP))

    def test_busy_gives_none(self):
        self.assertIsNone(SpeechTranslator(FakeLLM(busy=True)).translate(EN, "hi", KEEP))

    def test_english_and_empty_skip_the_ai(self):
        llm = FakeLLM(HI)
        t = SpeechTranslator(llm)
        self.assertIsNone(t.translate(EN, "en"))
        self.assertIsNone(t.translate("  ", "hi"))
        self.assertEqual(llm.calls, 0)

    def test_keep_terms_not_in_text_are_ignored(self):
        self.assertEqual(SpeechTranslator(FakeLLM(HI)).translate(EN, "hi", KEEP + ["Ibuprofen"]), HI)


if __name__ == "__main__":
    unittest.main()
