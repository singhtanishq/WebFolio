import unittest
from unittest.mock import patch
import daily

class Discovery(unittest.TestCase):
    def test_production(self):
        today=daily.NOW.date()
        days=[(today-daily.dt.timedelta(days=n)).isoformat() for n in range(1,8)]
        report=dict(releases=[dict(day=d,slots=3,covers=3) for d in days],approvals=[])
        self.assertIn("not yet verified",daily.production_summary(report,today))
        report["approvals"]=[dict(day=d,approved=3) for d in days]
        self.assertNotIn("not yet verified",daily.production_summary(report,today))
        report["releases"][1]["covers"]=2
        self.assertIn("not yet verified",daily.production_summary(report,today))
    def test_bulletin_requires_local_corroboration(self):
        self.assertTrue(daily.SENSITIVE.search(daily.BULLETINS[0][2]))
        feeds=[dict(primary=False,url="https://"+h+"/news",title="State of Utah cyber emergency") for h in ("one.org","two.org")]
        with patch.object(daily,"fetch") as fetch:
            self.assertEqual(list(daily.official_notices(feeds)),[])
            fetch.assert_not_called()
    def test_fresh_lane(self):
        for ready,remaining,expected in [(30,2,1),(30,1,1),(30,0,0),(31,2,1),(32,2,0)]:
            state=dict(ready=ready,target=30,discoveryRemaining=remaining,discoveryLimit=32,attemptsRemaining=4)
            with patch.object(daily,"retry_api",return_value=state), patch.object(daily,"attempt_ai",return_value=False) as ai,patch.object(daily,"summary"):
                daily.automate()
                self.assertEqual(ai.call_count,expected)

    def test_second_attempt_prefers_news_then_uses_documentation(self):
        with patch.object(daily,"choose",return_value=[]) as news,patch.object(daily,"choose_evergreen",return_value=[{"title":"test","url":"https://docs.python.org/3/library/logging.html"}]),patch.object(daily,"api",return_value={"prepared":True}),patch.object(daily,"summary"):
            self.assertTrue(daily.attempt_ai(dict(discoveryRemaining=1,usedURLs=[],recent=[])))
            news.assert_called_once()

    def test_no_draft_attempt_when_paced_or_daily_budget_unavailable(self):
        state=dict(ready=3,target=60,evergreenReady=3,coverReady=3,evergreenCovered=3,discoveryRemaining=2,discoveryLimit=62,attemptsRemaining=8,attemptsAvailable=0)
        with patch.object(daily,"retry_api",return_value=state),patch.object(daily,"attempt_ai") as ai,patch.object(daily,"summary"):
            daily.automate()
            ai.assert_not_called()

    def test_fresh_news_does_not_replace_evergreen_target(self):
        state=dict(ready=60,target=60,evergreenReady=58,coverReady=60,evergreenCovered=58,discoveryRemaining=0,discoveryLimit=62,attemptsRemaining=4,attemptsAvailable=4)
        with patch.object(daily,"retry_api",return_value=state),patch.object(daily,"attempt_ai",return_value=True) as ai,patch.object(daily,"summary"):
            daily.automate()
            ai.assert_called_once()

    def test_critical_inventory_prioritizes_evergreen(self):
        state=dict(ready=2,target=60,evergreenReady=2,evergreenCovered=2,coverReady=2,discoveryRemaining=2,discoveryLimit=62,attemptsAvailable=1)
        with patch.object(daily,"retry_api",return_value=state),patch.object(daily,"attempt_ai",return_value=True) as ai,patch.object(daily,"summary"):
            daily.automate()
            ai.assert_called_once_with(state,prefer_news=False)

    def test_document_rotation(self):
        options=[("https://docs.python.org/3/tutorial/","python"),("https://git-scm.com/docs/git-log","git")]
        recent=[{"sourceURLs":["https://docs.python.org/3/library/venv.html"]}]
        self.assertEqual(daily.rank_guides(options,recent,3)[0][1],"git")

    def test_document_parser(self):
        url="https://docs.python.org/3/library/logging.html"
        page=b"<h1 class='heading'>Logging</h1><main>"+b"Log an error. "*500+b"</main>"
        with patch.object(daily,'DOC_INDEXES',[]),patch.object(daily,'GUIDES',[(url,'Logging')]),patch.object(daily,'fetch',return_value=(page,url)):
            docs=daily.choose_evergreen([])
            self.assertEqual(docs[0]['url'],url)
            self.assertTrue(docs[0]['text'].startswith('Log an error.'))

    def test_long_lived_discovery_can_find_distinct_question_on_reused_source(self):
        url="https://support.apple.com/en-us/mac"
        page=b"<h1>Mac backup support</h1><main><h2>Restore individual files from a backup</h2>"+b"Restore a file from an available backup. "*220+b"</main>"
        with patch.object(daily,"official_links",return_value=[(url,"Apple Support")]),patch.object(daily,"GUIDES",[]),patch.object(daily,"fetch",return_value=(page,url)):
            docs=daily.choose_evergreen([url],[])
            self.assertEqual(docs[0]["url"],url)
            self.assertIn("Restore individual files",docs[0]["readerTopic"])

    def test_events(self):
        self.assertFalse(daily.BLOCK.search("Bank confirms ransomware attack"))
        self.assertTrue(daily.match({"title":"ExamplePay reports data breach"},{"title":"ExamplePay hacked in December"}))
        self.assertFalse(daily.match({"title":"ABC bank data breach"},{"title":"DEF bank data breach"}))

if __name__=="__main__":
    unittest.main()
