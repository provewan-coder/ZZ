
import json
import re
import hashlib
from pathlib import Path
from datetime import datetime, timezone
from urllib.parse import quote, urlparse, urlunparse

import feedparser
import requests
from bs4 import BeautifulSoup
from deep_translator import GoogleTranslator

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "exhibitions.json"

CATEGORIES = {
    "assistive": [
        "assistive technology",
        "rehabilitation technology",
        "輔具",
        "輔助科技"
    ],
    "longterm": [
        "long-term care",
        "elder care",
        "長照",
        "長期照護"
    ],
    "telemedicine": [
        "telemedicine",
        "telehealth",
        "遠距醫療"
    ],
    "smart": [
        "smart healthcare",
        "medical technology",
        "智慧醫療",
        "醫療科技"
    ]
}

COUNTRIES = {
    "Taiwan": "台灣",
    "Japan": "日本",
    "Germany": "德國",
    "Singapore": "新加坡",
    "South Korea": "韓國",
    "United States": "美國",
    "United Kingdom": "英國",
    "France": "法國",
    "Australia": "澳洲",
    "United Arab Emirates": "阿拉伯聯合大公國",
    "Indonesia": "印尼",
    "Malaysia": "馬來西亞",
    "Kenya": "肯亞",
    "Nigeria": "奈及利亞",
    "South Africa": "南非"
}

def translate(text):
    try:
        return GoogleTranslator(
            source="auto",
            target="zh-TW"
        ).translate(text)
    except Exception:
        return text

def detect_category(text):
    text = text.lower()

    for category, words in CATEGORIES.items():
        if any(word.lower() in text for word in words):
            return category

    return None

def get_country(text):
    for english, chinese in COUNTRIES.items():
        if english.lower() in text.lower():
            return chinese

    if "台灣" in text or "Taiwan" in text:
        return "台灣"

    return "待確認"

def clean_url(url):
    parsed = urlparse(url)
    return urlunparse((
        parsed.scheme,
        parsed.netloc.lower(),
        parsed.path.rstrip("/"),
        "", "", ""
    ))

def get_page(url):
    try:
        response = requests.get(
            url,
            timeout=15,
            headers={"User-Agent": "Mozilla/5.0"}
        )
        response.raise_for_status()

        soup = BeautifulSoup(response.text, "html.parser")

        for tag in soup(["script", "style", "noscript"]):
            tag.decompose()

        return " ".join(soup.stripped_strings)

    except Exception:
        return ""

def extract_dates(text):
    patterns = [
        r"(\d{4}[-/]\d{1,2}[-/]\d{1,2})"
        r"\s*(?:to|至|–|-)\s*"
        r"(\d{4}[-/]\d{1,2}[-/]\d{1,2})"
    ]

    for pattern in patterns:
        match = re.search(pattern, text, re.I)

        if match:
            return match.group(1).replace("/", "-"), \
                   match.group(2).replace("/", "-")

    return "", ""

def extract_city(text):
    cities = [
        "Taipei", "Tokyo", "Osaka", "Berlin",
        "Singapore", "Seoul", "London", "Paris",
        "台北", "高雄", "台中", "Dubai", "Jakarta", "Miami", "Lagos",
        "Kuala Lumpur", "Nairobi", "Johannesburg", "Düsseldorf"
    ]

    for city in cities:
        if city.lower() in text.lower():
            return city

    return ""

def extract_venue(text):
    patterns = [
        r"([A-Z][A-Za-z ,.&'-]{2,60}"
        r"(?:Convention Center|Exhibition Center|Messe))",
        r"(台北南港展覽館(?:一館|二館)?|台中國際展覽館|高雄展覽館|"
        r"Dubai Exhibition Centre|Dubai World Trade Centre|ICE Indonesia|"
        r"Landmark Centre|Miami Beach Convention Center|INTEX Osaka|MITEC|"
        r"Kenyatta International Convention Centre|Gallagher Convention Centre|"
        r"Tokyo Big Sight|Messe Düsseldorf)"
    ]

    for pattern in patterns:
        match = re.search(pattern, text, re.I)

        if match:
            return match.group(1)

    return ""

def make_id(title, country, start):
    raw = f"{title.lower()}|{country}|{start}"
    return hashlib.sha256(
        raw.encode("utf-8")
    ).hexdigest()[:16]

def collect():
    results = []

    for category, keywords in CATEGORIES.items():

        for keyword in keywords:

            query = quote(
                f'"{keyword}" exhibition OR expo'
            )

            feed_url = (
                "https://news.google.com/rss/search?q="
                + query
                + "&hl=en-US&gl=US&ceid=US:en"
            )

            feed = feedparser.parse(feed_url)

            for entry in feed.entries[:20]:

                title = entry.get("title", "")
                link = entry.get("link", "")

                summary = BeautifulSoup(
                    entry.get("summary", ""),
                    "html.parser"
                ).get_text(" ", strip=True)

                text = title + " " + summary

                detected = detect_category(text)

                if not detected:
                    continue

                try:
                    response = requests.get(
                        link,
                        timeout=15,
                        headers={
                            "User-Agent": "Mozilla/5.0"
                        }
                    )

                    source_url = clean_url(response.url)
                except Exception:
                    source_url = link

                page_text = get_page(source_url)
                full_text = text + " " + page_text

                start, end = extract_dates(full_text)
                country = get_country(full_text)

                region = (
                    "國內" if country == "台灣"
                    else "國外"
                )

                title_zh = (
                    title if region == "國內"
                    else translate(title)
                )

                category_names = {
                    "assistive": "輔具",
                    "longterm": "長照",
                    "telemedicine": "遠距醫療",
                    "smart": "智慧醫療"
                }

                official_url = (
                    source_url
                    if source_url else ""
                )

                item = {
                    "id": make_id(
                        title, country, start
                    ),
                    "title": title,
                    "title_zh": title_zh,
                    "country": country,
                    "region": region,
                    "year": (
                        int(start[:4]) if start else ""
                    ),
                    "category": detected,
                    "category_label": category_names[detected],
                    "start_date": start,
                    "end_date": end,
                    "city": extract_city(full_text),
                    "venue": extract_venue(full_text),
                    "official_url": official_url,
                    "source_url": source_url,
                    "source_name": "Google News RSS",
                    "verified": bool(
                        start and country != "待確認"
                        and official_url
                    ),
                    "updated_at": datetime.now(
                        timezone.utc
                    ).isoformat()
                }

                results.append(item)

    # Preserve official events curated in the JSON file. RSS discovery is additive;
    # it must never erase manually verified international listings when a feed is empty.
    if OUTPUT.exists():
        try:
            previous = json.loads(OUTPUT.read_text(encoding="utf-8"))
            results.extend(previous.get("exhibitions", []))
        except (OSError, json.JSONDecodeError, AttributeError):
            pass

    unique = {}

    for item in results:
        key = (
            item["title"].lower().strip(),
            item["country"],
            item["start_date"]
        )

        if key not in unique or item["verified"]:
            unique[key] = item

    output = list(unique.values())

    output.sort(
        key=lambda x: x["start_date"] or "9999-99-99"
    )

    OUTPUT.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    OUTPUT.write_text(
        json.dumps({
            "updated_at": datetime.now(
                timezone.utc
            ).isoformat(),
            "count": len(output),
            "exhibitions": output
        }, ensure_ascii=False, indent=2),
        encoding="utf-8"
    )

    print("展覽資料更新完成：", len(output))

if __name__ == "__main__":
    collect()
