import unittest
from unittest.mock import patch
import daily

class Discovery(unittest.TestCase):
    def test_fresh_lane(self):
        for ready,remaining,expected in [(30,2,1),(30,1,1),(30,0,0),(31,2,1),(32,2,0)]:
            state=dict(ready=ready,target=30,discoveryRemaining=remaining,discoveryLimit=32,attemptsRemaining=4)
            with patch.object(daily,"retry_api",return_value=state), patch.object(daily,"attempt_ai",return_value=False) as ai,patch.object(daily,"summary"):
                daily.automate()
                self.assertEqual(ai.call_count,expected)

    def test_second_attempt_uses_documentation(self):
        with patch.object(daily,"choose") as news,patch.object(daily,"choose_evergreen",return_value=[{"title":"test","url":"https://docs.python.org/3/library/logging.html"}]),patch.object(daily,"retry_api",return_value={"prepared":True}),patch.object(daily,"summary"):
            self.assertTrue(daily.attempt_ai(dict(discoveryRemaining=1,usedURLs=[],recent=[])))
            news.assert_not_called()

    def test_document_rotation(self):
        options=[("https://docs.python.org/3/tutorial/","python"),("https://git-scm.com/docs/git-log","git")]
        recent=[{"sourceURLs":["https://docs.python.org/3/library/venv.html"]}]
        self.assertEqual(daily.rank_guides(options,recent,3)[0][1],"git")

    def test_events(self):
        self.assertFalse(daily.BLOCK.search("Bank confirms ransomware attack"))
        self.assertTrue(daily.match({"title":"ExamplePay reports data breach"},{"title":"ExamplePay hacked in December"}))
        self.assertFalse(daily.match({"title":"ABC bank data breach"},{"title":"DEF bank data breach"}))

if __name__=="__main__":
    unittest.main()
