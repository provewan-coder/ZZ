import json
import os
import re
import time
import hashlib
from datetime import datetime
from urllib.parse import urlencode, urlparse

import feedparser
import requests
from bs4 import BeautifulSoup
from dateutil import parser as date_parser
from deep_translator import GoogleTranslator


OUTPUT_FILE = "data/exhibitions.json"
TIMEOUT = 18
MAX_RESULTS_PER_SEARCH = 6
REQUEST_DELAY = 0.4

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (compatible; HealthcareExhibitionCollector/1.0)"
    )
}

# 四大展覽領域。
# 各國搜尋時會搭配英文及當地語言關鍵字。
CATEGORIES = {
    "輔具": [
        "assistive technology exhibition",
        "assistive devices expo",
        "rehabilitation technology exhibition",
        "福祉用具 展示会",
        "介護用品 展覧会",
        "보조기기 전시회",
        "辅助器具 展览会",
        "อุปกรณ์ช่วยเหลือ งานแสดงสินค้า",
        "Hilfsmittel Messe",
        "aides techniques salon",
    ],
    "長照": [
        "long term care exhibition",
        "elder care expo",
        "aged care exhibition",
        "nursing care trade show",
        "介護 展示会",
        "요양 전시회",
        "养老 展览会",
        "งานแสดงสินค้า ดูแลผู้สูงอายุ",
        "Altenpflege Messe",
        "salon soins aux personnes âgées",
    ],
    "遠距醫療": [
        "telemedicine exhibition",
        "telehealth conference exhibition",
        "remote patient monitoring expo",
        "遠隔医療 展示会",
        "원격의료 전시회",
        "远程医疗 展览会",
        "งานแสดงสินค้า การแพทย์ทางไกล",
        "Telemedizin Messe",
        "salon télémédecine",
    ],
    "智慧醫療": [
        "smart healthcare exhibition",
        "digital health expo",
        "medical technology exhibition",
        "healthcare innovation trade show",
        "医療機器 展示会",
        "스마트 헬스케어 전시회",
        "智慧医疗 展览会",
        "งานแสดงสินค้า เทคโนโลยีการแพทย์",
        "Medizintechnik Messe",
        "salon santé numérique",
    ],
}

# Google News 地區版本。
# RSS 是搜尋來源，不代表活動一定在該國舉行。
COUNTRIES = [
    {"name": "台灣", "code": "TW", "lang": "zh-TW"},
    {"name": "日本", "code": "JP", "lang": "ja"},
    {"name": "韓國", "code": "KR", "lang": "ko"},
    {"name": "中國", "code": "CN", "lang": "zh-CN"},
    {"name": "新加坡", "code": "SG", "lang": "en"},
    {"name": "泰國", "code": "TH", "lang": "th"},
    {"name": "德國", "code": "DE", "lang": "de"},
    {"name": "英國", "code": "GB", "lang": "en"},
    {"name": "法國", "code": "FR", "lang": "fr"},
    {"name": "美國", "code": "US", "lang": "en"},
    {"name": "加拿大", "code": "CA", "lang": "en"},
    {"name": "澳洲", "code": "AU", "lang": "en"},
    {"name": "義大利", "code": "IT", "lang": "it"},
    {"name": "荷蘭", "code": "NL", "lang": "nl"},
    {"name": "印度", "code": "IN", "lang": "en"},
]

COUNTRY_ALIASES = {
    "Taiwan": "台灣",
    "Japan": "日本",
    "South Korea": "韓國",
    "Korea": "韓國",
    "China": "中國",
    "Singapore": "新加坡",
    "Thailand": "泰國",
    "Germany": "德國",
    "United Kingdom": "英國",
    "UK": "英國",
    "France": "法國",
    "United States": "美國",
    "USA": "美國",
    "Canada": "加拿大",
    "Australia": "澳洲",
    "Italy": "義大利",
    "Netherlands": "荷蘭",
    "India": "印度",
}

CHINESE_COUNTRY_ALIASES = {
    "臺灣": "台灣",
    "台湾": "台灣",
    "台灣": "台灣",
    "日本": "日本",
    "韓國": "韓國",
    "韩国": "韓國",
    "南韓": "韓國",
    "中國": "中國",
    "中国": "中國",
    "新加坡": "新加坡",
    "泰國": "泰國",
    "泰国": "泰國",
    "德國": "德國",
    "德国": "德國",
    "英國": "英國",
    "英国": "英國",
    "法國": "法國",
    "法国": "法國",
    "美國": "美國",
    "美国": "美國",
    "加拿大": "加拿大",
    "澳洲": "澳洲",
    "澳大利亞": "澳洲",
    "澳大利亚": "澳洲",
    "義大利": "義大利",
    "意大利": "義大利",
    "荷蘭": "荷蘭",
    "荷兰": "荷蘭",
    "印度": "印度",
}

# 常見城市名稱。這份清單用來從搜尋結果文字中辨識城市，
# 不是完整的全球城市資料庫。
CITY_ALIASES = {
    "台北": "台北",
    "臺北": "台北",
    "台中": "台中",
    "臺中": "台中",
    "高雄": "高雄",
    "東京": "東京",
    "大阪": "大阪",
    "京都": "京都",
    "首爾": "首爾",
    "釜山": "釜山",
    "新加坡": "新加坡",
    "曼谷": "曼谷",
    "柏林": "柏林",
    "杜塞道夫": "杜塞道夫",
    "倫敦": "倫敦",
    "伯明罕": "伯明罕",
    "巴黎": "巴黎",
    "紐約": "紐約",
    "拉斯維加斯": "拉斯維加斯",
    "芝加哥": "芝加哥",
    "多倫多": "多倫多",
    "溫哥華": "溫哥華",
    "雪梨": "雪梨",
    "墨爾本": "墨爾本",
    "米蘭": "米蘭",
    "阿姆斯特丹": "阿姆斯特丹",
    "新德里": "新德里",
    "孟買": "孟買",
}

ENGLISH_CITIES = [
    "Tokyo", "Osaka", "Kyoto", "Seoul", "Busan",
    "Singapore", "Bangkok", "Berlin", "Dusseldorf",
    "London", "Birmingham", "Paris", "New York",
    "Las Vegas", "Chicago", "Toronto", "Vancouver",
    "Sydney", "Melbourne", "Milan", "Amsterdam",
    "New Delhi", "Mumbai", "Taipei", "Taichung", "Kaohsiung",
]

EXHIBITION_WORDS = [
    "exhibition", "expo", "trade show", "trade fair",
    "conference", "congress", "fair", "展覽", "展会",
    "展示会", "전시회", "messe", "salon",
]

translator = GoogleTranslator(source="auto", target="zh-TW")


def make_session():
    session = requests.Session()
    session.headers.update(HEADERS)
    return session


SESSION = make_session()


def clean_text(value):
    if not value:
        return ""

    value = BeautifulSoup(str(value), "html.parser").get_text(" ")
    value = re.sub(r"\s+", " ", value)
    return value.strip()


def google_news_url(query, country):
    params = {
        "q": query,
        "hl": country["lang"],
        "gl": country["code"],
        "ceid": f'{country["code"]}:{country["lang"]}',
    }

    return "https://news.google.com/rss/search?" + urlencode(params)


def fetch_feed(query, country):
    url = google_news_url(query, country)

    try:
        feed = feedparser.parse(url)
        return feed.entries[:MAX_RESULTS_PER_SEARCH]
    except Exception as error:
        print(f"[RSS 讀取失敗] {country['name']} / {query}: {error}")
        return []


def fetch_page(url):
    if not url:
        return "", ""

    try:
        response = SESSION.get(url, timeout=TIMEOUT, allow_redirects=True)
        response.raise_for_status()

        content_type = response.headers.get("content-type", "")
        if "html" not in content_type.lower():
            return response.url, ""

        soup = BeautifulSoup(response.text, "html.parser")

        for tag in soup(["script", "style", "noscript"]):
            tag.decompose()

        text = clean_text(soup.get_text(" ", strip=True))
        return response.url, text[:12000]

    except requests.RequestException as error:
        print(f"[網頁讀取失敗] {url}: {error}")
        return url, ""


def find_official_url(url):
    if not url:
        return ""

    try:
        response = SESSION.get(
            url,
            timeout=TIMEOUT,
            allow_redirects=True
        )
        response.raise_for_status()

        soup = BeautifulSoup(response.text, "html.parser")
        base_host = urlparse(response.url).netloc.lower()

        official_words = [
            "official website",
            "official site",
            "visit website",
            "官網",
            "官方網站",
            "公式サイト",
            "공식 웹사이트",
        ]

        for link in soup.find_all("a", href=True):
            label = clean_text(link.get_text(" ", strip=True)).lower()

            if any(word.lower() in label for word in official_words):
                href = requests.compat.urljoin(response.url, link["href"])
                parsed = urlparse(href)

                if parsed.scheme in ("http", "https"):
                    if parsed.netloc.lower() != base_host:
                        return href

        return ""

    except requests.RequestException:
        return ""


def parse_date(text):
    if not text:
        return "", ""

    patterns = [
        # 2027-05-10 或 2027/05/10
        r"(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})日?",
    ]

    for pattern in patterns:
        match = re.search(pattern, text)

        if match:
            try:
                year, month, day = map(int, match.groups())
                start = datetime(year, month, day).date()
                return start.isoformat(), ""
            except ValueError:
                pass

    # 英文日期，例如 May 10, 2027
    try:
        date_match = re.search(
            r"\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)"
            r"[a-z]*\s+\d{1,2},?\s+20\d{2}\b",
            text,
            re.I
        )

        if date_match:
            date = date_parser.parse(date_match.group(0), fuzzy=True)
            return date.date().isoformat(), ""

    except (ValueError, OverflowError):
        pass

    return "", ""


def detect_country(text, default_country):
    # 先比對較長的國名，避免短字串先命中。
    for alias, country_name in sorted(
        COUNTRY_ALIASES.items(),
        key=lambda item: len(item[0]),
        reverse=True
    ):
        pattern = (
            r"(?<![A-Za-z])" +
            re.escape(alias) +
            r"(?![A-Za-z])"
        )

        if re.search(pattern, text, re.I):
            return country_name, "文字辨識"

    for alias, country_name in CHINESE_COUNTRY_ALIASES.items():
        if alias in text:
            return country_name, "文字辨識"

    return default_country, "依搜尋地區推定"


def detect_city(text):
    for city, normalized in CITY_ALIASES.items():
        if city in text:
            return normalized

    for city in ENGLISH_CITIES:
        pattern = r"(?<![A-Za-z])" + re.escape(city) + r"(?![A-Za-z])"

        if re.search(pattern, text, re.I):
            return city

    return ""


def detect_venue(text):
    patterns = [
        r"([A-Z][A-Za-z0-9&' -]{2,70}"
        r"(?:Convention Center|Exhibition Centre|Exhibition Center|"
        r"Convention Centre|Messe|Expo Center))",
        r"([\u4e00-\u9fff]{2,25}"
        r"(?:展覽館|會展中心|博覽中心|國際會議中心))",
    ]

    for pattern in patterns:
        match = re.search(pattern, text, re.I)
        if match:
            return match.group(1).strip()

    return ""


def translate_title(title):
    if not title:
        return ""

    # 中文標題不需要再翻譯。
    if re.search(r"[\u4e00-\u9fff]", title):
        return title

    try:
        translated = translator.translate(title)
        return translated or title
    except Exception as error:
        print(f"[翻譯失敗] {title}: {error}")
        return title


def looks_like_exhibition(text):
    lower = text.lower()

    return any(word.lower() in lower for word in EXHIBITION_WORDS)


def make_id(name, country, start_date):
    raw = f"{name}|{country}|{start_date}".lower()
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]


def build_record(entry, category, search_country):
    title = clean_text(entry.get("title", ""))
    summary = clean_text(entry.get("summary", ""))
    rss_url = entry.get("link", "")

    if not title:
        return None

    # 避免把完全不相關的新聞當成展覽。
    combined = f"{title} {summary}"

    if not looks_like_exhibition(combined):
        return None

    page_url, page_text = fetch_page(rss_url)
    full_text = f"{title} {summary} {page_text}"

    country_name, country_source = detect_country(
        full_text,
        search_country["name"]
    )

    start_date, end_date = parse_date(full_text)

    city = detect_city(full_text)
    venue = detect_venue(full_text)

    original_name = title
    chinese_name = translate_title(title)

    official_url = find_official_url(page_url)

    record = {
        "id": make_id(original_name, country_name, start_date),
        "name": original_name,
        "name_zh": chinese_name,
        "category": category,
        "region": "國內" if country_name == "台灣" else "國外",
        "country": country_name,
        "country_source": country_source,
        "city": city,
        "venue": venue,
        "start_date": start_date,
        "end_date": end_date,
        "official_url": official_url,
        "source_url": page_url or rss_url,
        "updated_at": datetime.utcnow().strftime("%Y-%m-%d"),
    }

    return record


def deduplicate(records):
    unique = {}

    for item in records:
        key = (
            item.get("name", "").strip().lower(),
            item.get("country", ""),
            item.get("start_date", ""),
        )

        if key not in unique:
            unique[key] = item
            continue

        # 重複資料中，保留欄位比較完整的版本。
        old = unique[key]

        for field in [
            "city", "venue", "official_url", "source_url", "end_date"
        ]:
            if not old.get(field) and item.get(field):
                old[field] = item[field]

    return list(unique.values())


def load_existing():
    if not os.path.exists(OUTPUT_FILE):
        return []

    try:
        with open(OUTPUT_FILE, "r", encoding="utf-8") as file:
            data = json.load(file)

        return data if isinstance(data, list) else []

    except (json.JSONDecodeError, OSError) as error:
        print(f"[舊資料讀取失敗] {error}")
        return []


def save_records(records):
    os.makedirs(os.path.dirname(OUTPUT_FILE), exist_ok=True)

    records.sort(
        key=lambda item: (
            item.get("start_date") or "9999-12-31",
            item.get("country") or "",
            item.get("name") or "",
        )
    )

    with open(OUTPUT_FILE, "w", encoding="utf-8") as file:
        json.dump(records, file, ensure_ascii=False, indent=2)


def main():
    print("開始蒐集國內外醫療照護展覽……")

    existing = load_existing()
    collected = []

    for country in COUNTRIES:
        print(f"\n===== 搜尋地區：{country['name']} =====")

        for category, keywords in CATEGORIES.items():
            for keyword in keywords:
                print(f"[搜尋] {category} / {keyword}")

                entries = fetch_feed(keyword, country)

                for entry in entries:
                    record = build_record(
                        entry,
                        category,
                        country
                    )

                    if record:
                        collected.append(record)
                        print(
                            f"[找到] {record['name']} "
                            f"({record['country']})"
                        )

                    time.sleep(REQUEST_DELAY)

    # 保留先前蒐集到的資料，再與新資料合併去重。
    combined = deduplicate(existing + collected)

    save_records(combined)

    domestic = sum(
        1 for item in combined if item.get("region") == "國內"
    )

    international = sum(
        1 for item in combined if item.get("region") == "國外"
    )

    print("\n===== 蒐集完成 =====")
    print(f"本次搜尋新增候選資料：{len(collected)}")
    print(f"資料總數：{len(combined)}")
    print(f"國內資料：{domestic}")
    print(f"國外資料：{international}")
    print(f"輸出檔案：{OUTPUT_FILE}")


if __name__ == "__main__":
    main()
