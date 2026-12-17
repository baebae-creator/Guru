#!/usr/bin/env python3
"""SEC 파서 단위 테스트 (표준 unittest, 외부 패키지 없음).

  python3 scripts/test_sec_parsers.py -v
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_sec_13f as sec  # noqa: E402

XML_13D = """<?xml version="1.0" encoding="UTF-8"?>
<edgarSubmission xmlns="http://www.sec.gov/edgar/schedule13D">
 <headerData><submissionType>SCHEDULE 13D/A</submissionType></headerData>
 <formData>
  <coverPageHeader>
   <amendmentNo>4</amendmentNo>
   <dateOfEvent>11/06/2026</dateOfEvent>
   <issuerInfo>
     <issuerCIK>0001829726</issuerCIK>
     <issuerCusips><issuerCusipNumber>89679M104</issuerCusipNumber></issuerCusips>
     <issuerName>Triple Flag Precious Metals Corp.</issuerName>
   </issuerInfo>
  </coverPageHeader>
  <reportingPersons>
   <reportingPersonInfo><percentOfClass>64.8</percentOfClass></reportingPersonInfo>
   <reportingPersonInfo><percentOfClass>64.8</percentOfClass></reportingPersonInfo>
  </reportingPersons>
  <items1To7>
   <item4><transactionPurpose>The Reporting Person acquired shares to seek a sale of the issuer and board representation.</transactionPurpose></item4>
  </items1To7>
  <aggregateAmountOwned>133241535.00</aggregateAmountOwned>
 </formData>
</edgarSubmission>"""

XML_13G = """<?xml version="1.0" encoding="UTF-8"?>
<edgarSubmission xmlns="http://www.sec.gov/edgar/schedule13g">
 <formData>
  <coverPageHeader>
    <eventDateRequiresFilingThisStatement>12/03/2026</eventDateRequiresFilingThisStatement>
    <issuerInfo>
      <issuerCik>0001833141</issuerCik>
      <issuerName>Helus Pharma Inc.</issuerName>
      <issuerCusips><issuerCusipNumber>423492107</issuerCusipNumber></issuerCusips>
    </issuerInfo>
    <designateRulesPursuantThisScheduleFiled>Rule 13d-1(c)</designateRulesPursuantThisScheduleFiled>
  </coverPageHeader>
  <coverPageHeaderReportingPersonDetails>
    <classPercent>5.1</classPercent>
    <classOwnership5PercentOrLess>N</classOwnership5PercentOrLess>
  </coverPageHeaderReportingPersonDetails>
  <reportingPersonBeneficiallyOwnedAggregateNumberOfShares>5002721.00</reportingPersonBeneficiallyOwnedAggregateNumberOfShares>
 </formData>
</edgarSubmission>"""

XML_13G_BELOW5 = """<edgarSubmission><formData>
  <issuerInfo><issuerCik>0001111111</issuerCik><issuerName>Small Co</issuerName></issuerInfo>
  <classPercent>0.0</classPercent><classOwnership5PercentOrLess>Y</classOwnership5PercentOrLess>
  <reportingPersonBeneficiallyOwnedAggregateNumberOfShares>611.0</reportingPersonBeneficiallyOwnedAggregateNumberOfShares>
</formData></edgarSubmission>"""


def row(issuer, cusip, value, shares, put=""):
    return dict(nameOfIssuer=issuer, cusip=cusip, titleOfClass="COM", value=value,
                sshPrnamt=shares, sshPrnamtType="SH", putCall=put)


class Parse13DTest(unittest.TestCase):
    def test_13d_body(self):
        info = sec.parse_13d_body(XML_13D, "SC 13D/A")
        self.assertEqual(info["issuer"], "Triple Flag Precious Metals Corp.")
        self.assertEqual(info["cusip"], "89679M104")
        self.assertEqual(info["issuerCik"], "0001829726")
        self.assertEqual(info["eventDate"], "2026-11-06")
        self.assertEqual(info["percent"], 64.8)
        self.assertEqual(info["shares"], 133241535)
        self.assertIn("sale of the issuer", info["purpose"])
        self.assertEqual(sec._purpose_ko("SC 13D/A", info["purpose"]), "이사회 개입")

    def test_13g_body(self):
        info = sec.parse_13d_body(XML_13G, "SC 13G")
        self.assertEqual(info["issuer"], "Helus Pharma Inc.")
        self.assertEqual(info["cusip"], "423492107")
        self.assertEqual(info["issuerCik"], "0001833141")
        self.assertEqual(info["eventDate"], "2026-12-03")
        self.assertEqual(info["percent"], 5.1)
        self.assertEqual(info["shares"], 5002721)
        self.assertEqual(sec._purpose_ko("SC 13G", info["purpose"]), "패시브 지분")

    def test_13g_below_five_percent(self):
        info = sec.parse_13d_body(XML_13G_BELOW5, "SC 13G/A")
        self.assertIsNone(info["percent"])
        self.assertEqual(info["shares"], 611)

    def test_purpose_labels(self):
        self.assertEqual(sec._purpose_ko("SC 13D", "to acquire all outstanding shares in a merger"), "매각·합병 추진")
        self.assertEqual(sec._purpose_ko("SC 13D", "shares are undervalued; seek shareholder value"), "주주가치 제고")
        self.assertEqual(sec._purpose_ko("SC 13D", "passive investment only"), "행동주의 투자")

    def test_parse_us_date(self):
        self.assertEqual(sec._parse_us_date("11/6/2026"), "2026-11-06")
        self.assertEqual(sec._parse_us_date("2026-11-06"), "2026-11-06")
        self.assertIsNone(sec._parse_us_date("n/a"))


class QuarterNormalizeTest(unittest.TestCase):
    def test_thousands_reported_values_are_scaled(self):
        # 2026년 공시라도 가액을 천 달러로 적은 제출인: 알파벳 913,232 ÷ 2,654,126주 = $0.34 → 천 달러 단위
        rows = [row("ALPHABET INC", "02079K305", 913232, 2654126),
                row("DELL TECHNOLOGIES", "24703L202", 887027, 1648902),
                row("MERCK & CO", "58933Y105", 737808, 5077473),
                row("HEWLETT PACKARD", "42824C109", 789757, 12361194)]
        q = sec._normalize_quarter(dict(filingDate="2026-11-06", reportDate="2026-09-30"), rows)
        self.assertEqual(q["total"], (913232 + 887027 + 737808 + 789757) * 1000)
        a = q["agg"][("02079K305", "")]
        self.assertEqual(a["value"], 913232 * 1000)
        self.assertEqual(a["shares"], 2654126)  # 주식 수는 그대로

    def test_dollar_reported_values_are_kept(self):
        rows = [row("CHEMED CORP", "16359R103", 30354707, 60100),
                row("MACYS INC", "55616P104", 29031750, 1275000),
                row("BATH & BODY WORKS", "070830104", 17512000, 1100000)]
        q = sec._normalize_quarter(dict(filingDate="2026-11-12", reportDate="2026-09-30"), rows)
        self.assertEqual(q["total"], 30354707 + 29031750 + 17512000)
        self.assertEqual(q["agg"][("16359R103", "")]["value"], 30354707)


class EstAvgTest(unittest.TestCase):
    def _q(self, states):
        """[(shares, value)] → chrono 분기 리스트."""
        return [{"agg": {("X", ""): {"shares": s, "value": v}}, "total": v} for s, v in states]

    def test_weighted_added_shares(self):
        # 1분기 100주 $10(=10/주), 2분기 200주 $16(=8/주 추가 100주 @8) → (100*10 + 100*8)/200 = 9
        chrono = self._q([(100, 1000), (200, 1600), (200, 1400)])
        self.assertAlmostEqual(sec._est_avg_price(("X", ""), chrono), 9.0, places=4)

    def test_split_is_not_a_purchase(self):
        # 100주 $1000(=10/주) → 1000주 $1100(10:1 분할, 1.1/주) → 증가분을 사지 않는다
        chrono = self._q([(100, 1000), (1000, 1100)])
        self.assertAlmostEqual(sec._est_avg_price(("X", ""), chrono), 10.0, places=4)

    def test_new_position_in_latest_quarter(self):
        chrono = self._q([(0, 0), (0, 0), (50, 2500)])
        self.assertAlmostEqual(sec._est_avg_price(("X", ""), chrono), 50.0, places=4)


class DateHelpersTest(unittest.TestCase):
    def test_shift_months(self):
        self.assertEqual(sec._shift_months("2026-09-30", -12), "2025-09-30")
        self.assertEqual(sec._shift_months("2026-03-31", -12), "2025-03-31")
        self.assertEqual(sec._shift_months("2026-01-31", -1), "2025-12-31")


if __name__ == "__main__":
    unittest.main(verbosity=2)
