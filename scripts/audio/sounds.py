# WHAT SOUNDS THE SAME IN NORWEGIAN (used by ear-check.py and short-clips.py).
# Compare rule (ours, stated once): capitals and punctuation do not count; a number in digits is the number in words; a letter is its name (S = ess);
# where the border between two written words lies is not heard (åtte hundre = åttehundre). Pairs with the same sound are listed in SAME.
# What CAN be heard counts: en / ett, stor / stort, sju / tjue, halv ni / ni. There is no "nearly right".
import re
import unicodedata

LANG = "no"
LEAD = "Lytt og gjenta."
# The names help with a sentence; one word alone gets LEAD instead (names do harm there: measured in the French course).
NAMES = "Norsk, i Oslo. Ingrid Berg, Hina Qureshi, Imran, Khalid Mansour, Rania, Yusuf, Ole, Lars, Kari Lund, Tøyen, Drøbak, Lillestrøm, Lønneveien, Faisalabad, Lahore, Alexandria, Pakistan, Egypt, Skatteetaten, t-banen, d-nummer, BankID."
ONES = "null en to tre fire fem seks sju åtte ni ti elleve tolv tretten fjorten femten seksten sytten atten nitten".split()
TENS = "_ _ tjue tretti førti femti seksti sytti åtti nitti".split()
ORDINALS = "_ første andre tredje fjerde femte sjette sjuende åttende niende tiende ellevte tolvte trettende fjortende femtende sekstende syttende attende nittende tjuende".split() + [f"tjue{o}" for o in "første andre tredje fjerde femte sjette sjuende åttende niende".split()] + ["trettiende", "trettiførste"]
W = "a-zæøåéèóäöü"
LETTERS = dict(zip("abcdefghijklmnopqrstuvwxyzæøå", "a be ce de e eff ge hå i jod kå ell em enn o pe ku ærr ess te u ve dobbeltve eks y sett æ ø å".split()))
LETTERS_ALSO = {"ah": "a", "bé": "be", "sé": "ce", "se": "ce", "dé": "de", "eh": "e", "é": "e", "ef": "eff", "æff": "eff", "gé": "ge", "ho": "hå", "je": "jod", "jodd": "jod", "jåd": "jod", "ko": "kå", "el": "ell", "æl": "ell", "æll": "ell", "emm": "em", "æm": "em", "en": "enn", "æn": "enn", "ænn": "enn", "oh": "o", "pé": "pe", "q": "ku", "er": "ærr", "err": "ærr", "ær": "ærr", "es": "ess", "æs": "ess", "æss": "ess", "té": "te", "uh": "u", "vé": "ve", "ex": "eks", "æks": "eks", "set": "sett", "zett": "sett", "zet": "sett", "sæt": "sett", "sætt": "sett", "öh": "ø", "øh": "ø", "åh": "å", "æh": "æ"}
NAME_OF = {v: k for k, v in LETTERS.items()}
SAME = [
    "hver vær_", "hvit vit", "hvitt vitt", "hvis viss", "hvor vor", "hjørne jørne", "hjørnet jørnet", "gjøre jøre", "gjør jør", "gjort jort", "hjem jem", "og å", "sju sjuv_ syv_ skju", "tjue kjue tjuge_", "app ap", "appen apen_", "cricket krikket kriket criquet krikett", "moské moske moskè", "moskéen moskeen", "juice djus jus", "toalett toalet", "toalettet toaletet", "meny menyen_",
    "klokken kl", "nummer nr", "kroner kr", "ok okay okei", "tv teve", "t-bane tbane", "t-banen tbanen", "d-nummer dnummer", "velbekomme vel_bekomme", "ett et", "enn en_", "fra fram_", "engelsk engelsk", "ti tid_", "sving svinge_", "servitør servitor", "programmerer programerer", "plattform platform", "kylling kjylling", "te the", "skjerf sjerf skjærf", "skjorte sjorte", "genser gensær", "bursdag bursda",
    # names: only another way to write the same sound
    "hina hena_ hinna heena hine_ hinar_ hinah", "imran imeran imron imraan emran", "khalid kalid khaled kalled kaled kallid chalid khalidd", "rania ranja raania ranya", "yusuf yousuf jusuf yousef yussuf josuf jussuf yusof youssef yusef", "ingrid ingrit", "ole ola_ olle_", "lars larsh", "kari kåri_ karri", "qureshi kureshi quraishi qureishi kuresji koreshi kureshy kurreshi", "mansour mansur mansor mansoor", "berg bærg", "lund lunn lun",
    "tøyen tøien", "drøbak drøbakk", "lillestrøm lille-strøm", "lønneveien lønnveien_ lønnevegen lønneveien", "faisalabad faisalaabad faizalabad faisalbad fajsalabad feisalabad", "lahore lahor lahår", "alexandria aleksandria", "egypt egypten_", "egyptisk egyptisk", "urdu ordu urdo", "halal hallal", "bankid bank-id", "skatteetaten skattetaten skatteetatten",
]


def number(n):
    if n < 20:
        return ONES[n]
    if n < 100:
        t, u = divmod(n, 10)
        return TENS[t] + ("" if u == 0 else ONES[u])
    if n < 1000:
        h, r = divmod(n, 100)
        return ("" if h == 1 else ONES[h] + " ") + "hundre" + ("" if r == 0 else " og " + number(r))
    if n < 10000:
        k, r = divmod(n, 1000)
        return ("" if k == 1 else ONES[k] + " ") + "tusen" + ("" if r == 0 else (" og " if r < 100 else " ") + number(r))
    return " ".join(ONES[int(d)] for d in str(n))


CLASS = {}
for group in SAME:
    g = [w.replace("-", "").replace("'", "") for w in group.split() if not w.endswith("_")]
    for w in g:
        CLASS[w] = g[0]


def words(s, digits="number", letters=False, et=False):
    """what is heard, as a list of sounds-alike classes"""
    s = unicodedata.normalize("NFC", s).replace("’", "'").replace("\u00a0", " ")
    if letters:  # A, Y, E → the listener writes AYE
        s = re.sub(r"\b[A-ZÆØÅ]{2,}\b", lambda m: " ".join(m[0]), s)
        s = re.sub(r"\b(?:dobbelt|dobbel|double)[ -]?(?:ve|v)\b", "dobbeltve", s.lower())
    s = s.lower().replace("'", "")
    s = re.sub(rf"\b([12]?\d|3[01]|\d)\.(?= ?(?:januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember|etasje|plass|er\b|kommer))", lambda m: ORDINALS[int(m[1])], s)
    s = re.sub(r"\bden ([12]?\d|3[01])\.(?=\s*$)", lambda m: "den " + ORDINALS[int(m[1])] if int(m[1]) else m[0], s)
    # a time in digits is read as it stands: 8.30 = åtte tretti. "halv ni", "kvart over" must be heard as words
    s = re.sub(r"\b(\d{1,2})[:.](\d\d)\b(?! ?kr)", lambda m: number(int(m[1])) + ("" if m[2] == "00" else " " + number(int(m[2]))), s)
    s = re.sub(r"(\d+)(?:,00|,-|,–)? ?kr\b\.?", r"\1 kroner", s)
    s = re.sub(r"(\d+) ?kg\b\.?", r"\1 kilo", re.sub(r"(\d+) ?%", r"\1 prosent", s))
    s = re.sub(r"(?<=\d)[ .](?=\d{3}\b)", "", s)
    s = re.sub(r"\d+", (lambda m: " " + " ".join(ONES[int(d)] for d in m[0]) + " ") if digits == "digits" else (lambda m: " " + number(int(m[0])) + " "), s)
    if et:  # 1 kilo = ett kilo, 100 = ett hundre
        s = re.sub(r"\ben\b", "ett", re.sub(r"(?<!\w )\bhundre\b", "ett hundre", s))
    s = re.sub(rf"(?<=[{W}])-(?=[{W}])", "" if not letters else " ", s)
    out = []
    for w in re.findall(rf"[{W}]+", s):
        if letters:
            w = LETTERS.get(w, w)
            w = LETTERS_ALSO.get(w, w)
        out.append(CLASS.get(w, w))
    return out


def spelled(s):
    """a row of three letters or letter names: "Y, I, U", "hå, i, enn, a" """
    t = re.split(r"[,.:?!–— -]+", s.strip(" .?!"))
    one = [x in NAME_OF or (len(x) == 1 and x.isalpha() and x.isupper()) for x in t]
    return any(all(one[i:i + 3]) for i in range(len(one) - 2))


def same(want, heard, voice=""):
    a = words(want)
    has_digit = re.search(r"\d", heard)
    for b in [words(heard)] + ([words(heard, "digits"), words(heard, et=True)] if has_digit else []):
        # where the border between two words is written is not heard: åtte hundre = åttehundre
        if a == b or "".join(a) == "".join(b):
            return True
    # the listener sometimes writes a short sentence twice; the clip's length is measured, so a clip that really says it twice fails there
    if any(len(b) == k * len(a) and b == a * k for b in (words(heard), words(heard, "digits")) for k in (2, 3)):
        return True
    row = spelled(want)
    if (row or len(want.strip(" .!?")) == 1) and words(want, letters=True) == words(heard, letters=True):
        return True
    # letters said one by one may be written as one word: hå, i, enn, a → HINA. The names around the row are compared by their class first
    if row:
        raw = lambda s: "".join(NAME_OF.get(w, w) for w in words(s, letters=True))
        return raw(want) == raw(heard)
    return False


RULES = [  # want, heard, is it the same sound?
    ("Jeg heter Hina.", "jeg heter Heena", True), ("Klokken er halv ni.", "Klokken er halv 9.", True), ("Klokken er halv ni.", "Klokken er 8.30.", False), ("Klokken er halv ni.", "Klokken er ni.", False), ("tjueåtte", "28", True), ("enogtjue", "21", False), ("femti", "50", True), ("seksti", "60", True), ("sytti", "70", True), ("åtti", "80", True), ("nitti", "90", True), ("seksti", "50", False), ("femti", "femten", False), ("tretti", "tretten", False), ("sytti", "sytten", False),
    ("Den koster åtte hundre kroner.", "Den koster 800 kr.", True), ("ett hundre", "100", True), ("hundre", "100", True), ("Ett kilo tomater, takk.", "1 kilo tomater, takk.", True), ("Lørdag den tjuende er det fest.", "Lørdag den 20. er det fest.", True), ("Vi bor i tredje etasje.", "Vi bor i 3. etasje.", True), ("Vi bor i tredje etasje.", "Vi bor i 4. etasje.", False), ("to hundre og femti kroner", "250 kroner", True), ("to hundre og femti kroner", "215 kroner", False),
    ("Hina: hå, i, enn, a.", "Hina, H, I, N, A.", True), ("Hina: hå, i, enn, a.", "Hina H-I-N-A", True), ("Hina: hå, i, enn, a.", "Hina, HINA.", True), ("Hina: hå, i, enn, a.", "Hina, H, I, N.", False), ("Lars: ell, a, ærr, ess.", "Lars, L-A-R-S.", True), ("Lars: ell, a, ærr, ess.", "Lars, L-A-S.", False), ("Y, I, U, O, Å.", "Y, I, U, O, Å.", True), ("Y, I, U, O, Å.", "Y, E, U, O, Å.", False), ("B, P, D, T, G, K.", "BPDTGK", True), ("C, J, Q, X, Z.", "C, J, Q, X, Z", True), ("C, J, Q, X, Z.", "C, J, Q, X", False),
    ("H", "Hå.", True), ("W", "Dobbelt-v.", True), ("Z", "Sett!", True), ("J", "Jod.", True), ("E", "Æ.", False), ("Å", "O.", False), ("B", "D.", False), ("S", "Ess.", True), ("Hei! H, E, I.", "Hei! H-E-I.", True), ("Hei! H, E, I.", "Hei! H-E.", False),
    ("en", "et", False), ("Bordet er stort.", "Bordet er stor.", False), ("ett", "et", True), ("spise", "spiser", False), ("hus", "huset", False), ("mann", "mannen", False), ("kjøpe", "kjøper", False), ("Bussen kjører til Tøyen.", "Bussen kjører til Tøyen", True), ("lærer", "lære", False), ("gutt", "gutter", False),
    ("Vær så god.", "Vær så god!", True), ("Vær så god.", "Versågod.", False), ("Jeg liker cricket.", "Jeg liker krikket.", True), ("Jeg har fri.", "Jeg har fri, takk.", False), ("Takk.", "Takk. Takk.", True), ("Takk. Ha det!", "Takk. Takk.", False), ("Er moskéen her?", "Er moskeen her?", True), ("Jeg tar t-banen.", "Jeg tar T-banen.", True), ("Har du et d-nummer?", "Har du et D-nummer?", True), ("ti", "til", False), ("tolv", "tog", False), ("nå", "ny", False), ("Vi ses på torsdag.", "Vi ses på tirsdag.", False), ("Den er billig.", "Det er billig.", False), ("Ta bussen.", "Ta bussene.", False),
    ("tretti-åtte", "38", True), ("trettiåtte", "38", True), ("trettiåtte", "48", False), ("tjueen", "21", True), ("sekstifem", "65", True),
]
