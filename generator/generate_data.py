"""
Families First Data Platform - synthetic data generator.

Builds a linked, fully fictional dataset of 100 families for the Royal Borough of
Greenwich Families First prototype: people, relationships, places, multi-agency
signals (Housing, DWP/LIFT, Police, Health, Education, Children's Services),
episodes of support, multi-agency actions, staff and data-source metadata.

Every person, address, school, GP practice and event is invented. Ward names and
approximate centroids are real so the map is meaningful; nothing else is.

Usage:  python generator/generate_data.py            (seed 42)
        python generator/generate_data.py --seed 7
Outputs: app/data/data.js  (window.FF_DATA = {...})
         app/data/csv/*.csv (one file per table)
"""
import argparse
import csv
import json
import os
import random
from datetime import date, timedelta

TODAY = date(2026, 12, 8)
PROGRAMME_START = date(2025, 4, 1)
ROLLOUT = date(2026, 4, 1)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "app", "data")

# --------------------------------------------------------------------------
# Reference data
# --------------------------------------------------------------------------
# (name, lat, lng, deprivation weight - higher = more families sampled)
WARDS = [
    ("Abbey Wood", 51.4885, 0.1200, 7),
    ("Blackheath Westcombe", 51.4735, 0.0160, 2),
    ("Charlton Hornfair", 51.4790, 0.0405, 4),
    ("Charlton Village & Riverside", 51.4880, 0.0370, 4),
    ("East Greenwich", 51.4855, 0.0060, 3),
    ("Eltham Page", 51.4490, 0.0460, 5),
    ("Eltham Park & Progress", 51.4575, 0.0640, 2),
    ("Eltham Town & Avery Hill", 51.4475, 0.0720, 2),
    ("Greenwich Creekside", 51.4785, -0.0195, 4),
    ("Greenwich Park", 51.4770, -0.0010, 1),
    ("Greenwich Peninsula", 51.4970, 0.0060, 3),
    ("Kidbrooke Park", 51.4600, 0.0360, 2),
    ("Kidbrooke Village & Sutcliffe", 51.4625, 0.0240, 3),
    ("Middle Park & Horn Park", 51.4430, 0.0290, 5),
    ("Mottingham, Coldharbour & New Eltham", 51.4355, 0.0560, 4),
    ("Plumstead & Glyndon", 51.4845, 0.0850, 7),
    ("Plumstead Common", 51.4765, 0.0880, 5),
    ("Shooters Hill", 51.4685, 0.0680, 3),
    ("Thamesmead Moorings", 51.4975, 0.0990, 7),
    ("West Thamesmead", 51.5030, 0.1160, 6),
    ("Woolwich Arsenal", 51.4925, 0.0700, 7),
    ("Woolwich Common", 51.4790, 0.0590, 6),
    ("Woolwich Dockyard", 51.4910, 0.0540, 6),
]

ETHNIC_GROUPS = {
    # key: (weight, DfE code(s) label, languages, female names, male names,
    #       girl names, boy names, surnames)
    "WBRI": (36, "White British", ["English"],
             ["Jade", "Chloe", "Emma", "Kayleigh", "Stacey", "Lauren", "Gemma", "Hannah", "Sophie", "Amy", "Leanne", "Danielle"],
             ["Daniel", "Ryan", "Lee", "Jamie", "Craig", "Liam", "Michael", "Adam", "Dean", "Scott", "Wayne", "Gary"],
             ["Olivia", "Ava", "Isla", "Poppy", "Lily", "Freya", "Ella", "Ruby", "Maisie", "Evie"],
             ["Harry", "Alfie", "Freddie", "Charlie", "George", "Archie", "Jack", "Leo", "Tommy", "Mason"],
             ["Smith", "Walker", "Turner", "Hughes", "Barker", "Collins", "Price", "Mason", "Wright", "Cooper",
              "Fletcher", "Ward", "Harris", "Bennett", "Lewis", "Parker", "Stevens", "Day", "Harding", "Bishop"]),
    "BAFR": (22, "Black African", ["English", "Yoruba", "Twi", "Igbo"],
             ["Adaeze", "Funmilayo", "Abena", "Ngozi", "Akosua", "Blessing", "Chioma", "Yetunde", "Efua", "Bisola"],
             ["Oluwaseun", "Kwame", "Emeka", "Kofi", "Tunde", "Chinedu", "Yaw", "Femi", "Kwesi", "Segun"],
             ["Tiwa", "Zara", "Amara", "Esi", "Adanna", "Ife", "Precious", "Favour"],
             ["Tobi", "Kwabena", "David", "Samuel", "Daniel", "Joshua", "Ayo", "Emmanuel"],
             ["Adeyemi", "Okafor", "Mensah", "Boateng", "Okonkwo", "Asante", "Oyelaran", "Owusu", "Eze",
              "Adebayo", "Nwosu", "Appiah", "Ogunleye", "Darko"]),
    "BCRB": (9, "Black Caribbean", ["English"],
             ["Shanice", "Tanya", "Marcia", "Simone", "Keisha", "Natalie", "Chantelle"],
             ["Marcus", "Andre", "Leon", "Dwayne", "Jerome", "Carl", "Delroy"],
             ["Amani", "Jada", "Nia", "Imani", "Maya", "Kiara"],
             ["Malachi", "Kai", "Tyrese", "Elijah", "Leo", "Josiah"],
             ["Campbell", "Brown", "Williams", "Thompson", "Grant", "Clarke", "Francis", "Reid", "Morgan"]),
    "MWBC": (9, "Mixed White & Black Caribbean", ["English"], None, None,
             ["Maya", "Leah", "Skye", "Aaliyah", "Mia"],
             ["Leo", "Kai", "Reuben", "Jayden", "Isaac"], None),
    "ANEP": (6, "Asian Other (Nepali)", ["Nepali"],
             ["Sita", "Gita", "Anjali", "Puja", "Sabina", "Rita"],
             ["Ram", "Bikash", "Suman", "Dipesh", "Prakash", "Rajesh"],
             ["Aashika", "Prisha", "Samiksha", "Riya"],
             ["Aarav", "Sujal", "Rohan", "Kiran"],
             ["Gurung", "Rai", "Limbu", "Thapa", "Magar", "Tamang"]),
    "ASTH": (6, "Asian (Indian / Pakistani / Bangladeshi)", ["English", "Punjabi", "Bengali", "Urdu"],
             ["Priya", "Fatima", "Aisha", "Nusrat", "Harpreet", "Shabana"],
             ["Imran", "Sandeep", "Arif", "Rahul", "Jaswinder", "Tariq"],
             ["Aaliyah", "Inaya", "Simran", "Maryam"],
             ["Ayaan", "Zayn", "Arjun", "Ibrahim"],
             ["Patel", "Begum", "Khan", "Singh", "Ahmed", "Hussain", "Kaur", "Rahman"]),
    "WOTH": (7, "White Other (Eastern European)", ["Polish", "Romanian", "Lithuanian"],
             ["Agnieszka", "Ioana", "Justyna", "Elena", "Monika", "Rasa"],
             ["Tomasz", "Andrei", "Marius", "Pawel", "Jonas", "Bogdan"],
             ["Zuzanna", "Maria", "Lena", "Amelia", "Ana"],
             ["Jakub", "Antoni", "Luca", "Matei", "Lukas"],
             ["Nowak", "Popescu", "Kowalczyk", "Ionescu", "Kazlauskas", "Wisniewski", "Dumitru", "Zielinski"]),
    "BSOM": (3, "Black African (Somali)", ["Somali"],
             ["Hodan", "Amina", "Fadumo", "Ifrah"],
             ["Abdi", "Mohamed", "Hassan", "Ahmed"],
             ["Hibo", "Sagal", "Ayan"],
             ["Yusuf", "Abdirahman", "Mustafa"],
             ["Farah", "Warsame", "Osman", "Abdullahi"]),
    "AOTH": (2, "Asian Other (Vietnamese / Chinese)", ["Vietnamese", "Cantonese"],
             ["Linh", "Mei", "Thu"],
             ["Minh", "Wei", "Hung"],
             ["An", "Lily", "Hoa"],
             ["Bao", "Kevin", "Jun"],
             ["Nguyen", "Tran", "Chen", "Li"]),
}

PRIMARY_SCHOOLS = ["Riverside Primary", "Thameside Primary", "Brookhill Primary", "Hornfair Primary",
                   "Peninsula Primary", "Eltham Green Primary", "Plumstead Manor Primary", "Moorings Primary",
                   "Ferryview Primary", "Kidbrooke Park Primary", "Common Lane Primary", "Dockyard Primary"]
SECONDARY_SCHOOLS = ["Woolwich Academy", "Thamesmead Community College", "Shooters Hill High",
                     "Eltham Hill Academy", "Greenwich Creek School", "Charlton Park Academy"]
NURSERIES = ["Little Acorns Nursery", "Bright Steps Nursery", "Rainbow Tree Pre-school", "Dockside Day Nursery"]
GP_PRACTICES = ["Woolwich Riverside Medical Centre", "Plumstead Health Practice", "Thamesmead Surgery",
                "Eltham Park Medical Group", "Greenwich Creek Practice", "Charlton Village Surgery",
                "Abbey Wood Family Practice"]
FAMILY_HUBS = ["Woolwich Best Start Family Hub", "Thamesmead Best Start Family Hub",
               "Eltham Best Start Family Hub", "Greenwich Best Start Family Hub"]
TA_IN_BOROUGH = [("Harbour House (TA hostel)", "Woolwich Arsenal"),
                 ("Ferry Approach Annexe (TA)", "Woolwich Dockyard"),
                 ("Thamesview Lodge (TA)", "Thamesmead Moorings"),
                 ("Eltham Hill Court (TA)", "Eltham Page")]
TA_OUT_BOROUGH = [("Bexleyheath nightly-let (TA)", "Bexley (out of borough)", 51.4570, 0.1390),
                  ("Dartford B&B (TA)", "Dartford (out of borough)", 51.4460, 0.2180),
                  ("Lewisham annexe (TA)", "Lewisham (out of borough)", 51.4626, -0.0115),
                  ("Barking self-contained (TA)", "Barking & Dagenham (out of borough)", 51.5390, 0.0810)]

STREETS = ["Wellington St", "Powis St", "Plumstead High St", "Lakedale Rd", "Harrow Manorway", "Yarnton Way",
           "Eltham High St", "Well Hall Rd", "Charlton Church Ln", "Woolwich Rd", "Trafalgar Rd", "Blackheath Hill",
           "Kidbrooke Park Rd", "Middle Park Ave", "Mottingham Rd", "Shooters Hill Rd", "Bugsby's Way",
           "Creek Rd", "Wickham Ln", "Griffin Rd", "Abbey Wood Rd", "Bassant Rd", "Coldharbour Ln", "Footscray Rd"]

# Staff: (name, role, team, service, caseload capacity)
STAFF = [
    ("Liam Carter", "Family Help Practitioner", "Family Help - East", "Family Help", 18),
    ("Precious Oduya", "Family Help Practitioner", "Family Help - East", "Family Help", 18),
    ("Hannah Reeves", "Family Help Social Worker", "Family Help - West", "Family Help", 16),
    ("Kwesi Ampofo", "Family Help Social Worker", "Family Help - West", "Family Help", 16),
    ("Sophie Lang", "Family Help Social Worker", "Family Help - South", "Family Help", 16),
    ("Daniel Okoro", "Family Help Practitioner", "Family Help - South", "Family Help", 18),
    ("Rachel Tsang", "Senior Practitioner", "Family Help - East", "Family Help", 12),
    ("Martina Kovacs", "Child Protection Social Worker", "MACPT", "MACPT", 14),
    ("James Whitfield", "Child Protection Social Worker", "MACPT", "MACPT", 14),
    ("Aisha Bello", "Child Protection Social Worker", "MACPT", "MACPT", 14),
    ("Tom Nolan", "Adolescent Safeguarding Practitioner", "Adolescent Safeguarding", "Adolescent Safeguarding", 12),
    ("Zainab Hussain", "Adolescent Safeguarding Practitioner", "Adolescent Safeguarding", "Adolescent Safeguarding", 12),
    ("Grace Mensah", "FGDM Coordinator", "Family Group Decision Making", "FGDM", 20),
    ("Owen Price", "FGDM Coordinator", "Family Group Decision Making", "FGDM", 20),
    ("Nadia Rahman", "MASH Social Worker", "MASH / Front Door", "MASH", 25),
    ("Chris Doyle", "MASH Police Liaison (DC)", "MASH / Front Door", "Police", 30),
    ("Helen Booth", "Housing Officer (Tenancy Sustainment)", "Housing Services", "Housing", 30),
    ("Femi Adebayo", "Housing Officer (Rent & Income)", "Housing Services", "Housing", 30),
    ("Lucy Graham", "Temporary Accommodation Officer", "Housing Options & TA", "Housing", 30),
    ("Dev Sharma", "Housing Options Officer", "Housing Options & TA", "Housing", 30),
    ("Joanne Pike", "Health Visitor", "0-19 Health Service", "Health", 25),
    ("Mei Lin", "Health Visitor", "0-19 Health Service", "Health", 25),
    ("Sarah Quinn", "School Nurse", "0-19 Health Service", "Health", 25),
    ("Dr Ruth Ellis", "GP Safeguarding Lead", "Primary Care (SEL ICB)", "Health", 40),
    ("Imogen Hart", "Perinatal Mental Health Nurse", "Oxleas Perinatal Team", "Health", 20),
    ("Mark Adeleke", "Education Welfare Officer", "Attendance & Inclusion", "Education", 30),
    ("Bethany Cole", "Education Welfare Officer", "Attendance & Inclusion", "Education", 30),
    ("Paul Novak", "Jobcentre Plus Partnership Manager", "DWP Greenwich", "Welfare", 40),
    ("Kerry Walsh", "LIFT Financial Inclusion Adviser", "Financial Inclusion (LIFT)", "Welfare", 40),
    ("Amara Nwosu", "IDVA (Domestic Abuse Advocate)", "Domestic Abuse Service", "Domestic Abuse", 20),
    ("Gareth Lloyd", "Adult Mental Health Practitioner", "Oxleas Adult MH", "Adult Health", 25),
    ("Siobhan Burke", "Substance Misuse Worker", "Greenwich Drug & Alcohol Service", "Adult Health", 25),
]

LEVELS = ["Emerging (not open)", "Universal Early Support", "Family Help (Targeted)",
          "Family Help (s17 CIN)", "Child Protection (MACPT)", "Looked After", "Closed - post-closure monitoring"]
LEVEL_COUNTS = [12, 14, 28, 16, 10, 6, 14]

# Event types: code -> (label, domain, source system, person kind, age range for child)
EVENT_TYPES = {
    "POL_DA": ("Domestic abuse incident notified", "Police", "MET Police (CRIS / Operation Encompass)", "adult", None),
    "POL_ARREST": ("Arrest of household adult", "Police", "MET Police (CRIS)", "adult", None),
    "POL_EFH": ("Exploitation / extra-familial harm concern", "Police", "MET Police / Adolescent Safeguarding", "child", (12, 17)),
    "POL_MISSING": ("Child reported missing", "Police", "MET Police (Merlin)", "child", (11, 17)),
    "HSG_ARREARS": ("Rent arrears over 8 weeks", "Housing", "Tenancy & Revenue (Northgate)", "adult", None),
    "HSG_NOSP": ("Notice of Seeking Possession served", "Housing", "Tenancy & Revenue (Northgate)", "adult", None),
    "HSG_HOMELESS": ("Homelessness application", "Housing", "Housing Options (Jigsaw)", "adult", None),
    "HSG_TA": ("Placed in temporary accommodation", "Housing", "TA Management System", "adult", None),
    "HSG_TA_MOVE": ("TA move / out-of-borough placement", "Housing", "TA Management System", "adult", None),
    "WEL_JOBLOSS": ("Job loss / new Universal Credit claim", "Welfare", "DWP / Jobcentre Plus", "adult", None),
    "WEL_SANCTION": ("UC sanction or benefit cap applied", "Welfare", "DWP / Jobcentre Plus", "adult", None),
    "WEL_LIFT": ("LIFT: household income shortfall", "Welfare", "LIFT (Policy in Practice)", "adult", None),
    "HLT_IMMS": ("Missed childhood immunisations", "Health", "GP / Child Health Information System", "child", (0, 5)),
    "HLT_AMH": ("Adult mental health referral", "Health", "GP / Oxleas NHS", "adult", None),
    "HLT_PERINATAL": ("Perinatal mental health referral", "Health", "Oxleas Perinatal", "mother", None),
    "HLT_AE": ("Child A&E attendance (injury)", "Health", "NHS A&E (Queen Elizabeth Hospital)", "child", (0, 17)),
    "HLT_HV_MISSED": ("Missed health visitor review", "Health", "0-19 Health Service (SystmOne)", "child", (0, 3)),
    "HLT_CAMHS": ("CAMHS referral", "Health", "CAMHS (Oxleas)", "child", (8, 17)),
    "HLT_SUBSTANCE": ("Adult substance misuse referral", "Health", "Drug & Alcohol Service", "adult", None),
    "EDU_ABSENCE": ("Persistent absence (<90% attendance)", "Education", "School MIS / Education Management System", "child", (5, 16)),
    "EDU_SEVERE": ("Severe absence (<50% attendance)", "Education", "School MIS / Education Management System", "child", (5, 16)),
    "EDU_LATE": ("Lateness pattern reported to MASH", "Education", "School DSL / MASH", "child", (4, 16)),
    "EDU_SUSP": ("Suspension", "Education", "Education Management System", "child", (5, 16)),
    "EDU_PEX": ("Permanent exclusion", "Education", "Education Management System", "child", (5, 16)),
    "EDU_CME": ("Child missing education", "Education", "Education Management System", "child", (5, 16)),
    "EDU_DSL": ("School DSL safeguarding concern", "Education", "School DSL / MASH", "child", (3, 17)),
    "SC_MASH": ("MASH contact - no further action", "Children's Services", "Liquidlogic (LCS)", "child", (0, 17)),
}

THEMES = {
    "domestic_abuse": ["POL_DA", "POL_DA", "EDU_DSL", "HLT_AMH", "HLT_AE", "SC_MASH", "POL_ARREST"],
    "mental_health": ["HLT_AMH", "HLT_PERINATAL", "HLT_HV_MISSED", "HLT_IMMS", "EDU_LATE", "HLT_CAMHS"],
    "housing": ["HSG_ARREARS", "HSG_NOSP", "HSG_HOMELESS", "HSG_TA", "HSG_TA_MOVE", "EDU_LATE", "EDU_ABSENCE"],
    "financial": ["WEL_JOBLOSS", "WEL_SANCTION", "WEL_LIFT", "HSG_ARREARS", "WEL_LIFT"],
    "education": ["EDU_ABSENCE", "EDU_LATE", "EDU_SUSP", "EDU_SEVERE", "EDU_DSL", "EDU_CME"],
    "neglect_health": ["HLT_IMMS", "HLT_HV_MISSED", "HLT_AE", "EDU_LATE", "EDU_DSL", "SC_MASH"],
    "adolescent": ["POL_MISSING", "POL_EFH", "EDU_SUSP", "EDU_PEX", "HLT_CAMHS", "EDU_SEVERE"],
    "substance": ["HLT_SUBSTANCE", "POL_ARREST", "EDU_LATE", "HLT_IMMS", "SC_MASH"],
}

REFERRAL_SOURCES = ["Police", "School", "Health", "Housing", "Self / family", "LA services", "Anonymous / other"]

CONDITIONS = ["ADHD", "Autism", "Asthma", "Speech & language delay", "SEMH needs", "Eczema", "Epilepsy"]

R = random.Random()


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------
def wchoice(items, weights):
    return R.choices(items, weights=weights, k=1)[0]


def rdate(start, end):
    if end <= start:
        return start
    return start + timedelta(days=R.randint(0, (end - start).days))


def iso(d):
    return d.isoformat() if d else None


def jitter(lat, lng, r=0.0045):
    return round(lat + R.uniform(-r, r), 5), round(lng + R.uniform(-r * 1.6, r * 1.6), 5)


def age_on(dob, on=TODAY):
    return on.year - dob.year - ((on.month, on.day) < (dob.month, dob.day))


def dob_for_age(age):
    return TODAY - timedelta(days=int(age * 365.25) + R.randint(0, 364))


class Ids:
    def __init__(self):
        self.c = {}

    def next(self, prefix, width=4):
        self.c[prefix] = self.c.get(prefix, 0) + 1
        return f"{prefix}{self.c[prefix]:0{width}d}"


ids = Ids()


# --------------------------------------------------------------------------
# Generator
# --------------------------------------------------------------------------
def build(seed):
    R.seed(seed)
    wards = [{"id": f"W{i+1:02d}", "name": n, "lat": la, "lng": ln, "deprivation_weight": w}
             for i, (n, la, ln, w) in enumerate(WARDS)]
    ward_by_name = {w["name"]: w for w in wards}

    # Organisations ---------------------------------------------------------
    orgs = []

    def add_org(kind, name, ward=None, lat=None, lng=None):
        w = ward_by_name.get(ward) if ward else R.choice(wards)
        if lat is None:
            lat, lng = jitter(w["lat"], w["lng"], 0.003)
        o = {"id": ids.next("O", 3), "type": kind, "name": name, "ward": w["name"] if w else ward,
             "lat": lat, "lng": lng}
        orgs.append(o)
        return o

    prim = [add_org("Primary school", n) for n in PRIMARY_SCHOOLS]
    sec = [add_org("Secondary school", n) for n in SECONDARY_SCHOOLS]
    nurs = [add_org("Nursery", n) for n in NURSERIES]
    gps = [add_org("GP practice", n) for n in GP_PRACTICES]
    hubs = [add_org("Family Hub", n, ward=wd) for n, wd in zip(
        FAMILY_HUBS, ["Woolwich Common", "Thamesmead Moorings", "Eltham Page", "Greenwich Creekside"])]
    ta_in = [add_org("TA provider", n, ward=wd) for n, wd in TA_IN_BOROUGH]
    ta_out = [{"id": ids.next("O", 3), "type": "TA provider", "name": n, "ward": wd, "lat": la, "lng": ln}
              for n, wd, la, ln in TA_OUT_BOROUGH]
    orgs.extend(ta_out)

    def nearest(lst, lat, lng):
        return min(lst, key=lambda o: (o["lat"] - lat) ** 2 + (o["lng"] - lng) ** 2)

    def near_pick(lst, lat, lng):
        # mostly nearest, sometimes second nearest
        s = sorted(lst, key=lambda o: (o["lat"] - lat) ** 2 + (o["lng"] - lng) ** 2)
        return s[0] if R.random() < 0.7 or len(s) < 2 else s[1]

    # Staff ----------------------------------------------------------------
    staff = [{"id": f"S{i+1:02d}", "name": n, "role": ro, "team": t, "service": s, "capacity": c}
             for i, (n, ro, t, s, c) in enumerate(STAFF)]
    by_service = {}
    for s in staff:
        by_service.setdefault(s["service"], []).append(s)

    families, people, rels, addresses, events, episodes, referrals = [], [], [], [], [], [], []
    actions, allocations, feedback = [], [], []

    level_list = []
    for lvl, n in zip(LEVELS, LEVEL_COUNTS):
        level_list += [lvl] * n
    R.shuffle(level_list)

    eg_keys = list(ETHNIC_GROUPS)
    eg_w = [ETHNIC_GROUPS[k][0] for k in eg_keys]

    def make_person(fid, first, last, sex, dob, ethnicity, language, role, household, address_id, **kw):
        p = {"id": ids.next("P"), "family_ids": [fid], "first_name": first, "last_name": last, "sex": sex,
             "dob": iso(dob), "ethnicity": ethnicity, "language": language, "role": role,
             "household": household, "address_id": address_id, "school_id": None, "gp_id": None,
             "send": None, "conditions": [], "legal_status": None, "placement": None,
             "attendance_pct": None, "nhs_no": f"*** *** {R.randint(1000, 9999)}",
             "is_child": age_on(dob) < 18}
        p.update(kw)
        people.append(p)
        return p

    def add_address(label, kind, lat, lng, ward, frm=None, to=None, org_id=None):
        a = {"id": ids.next("A"), "label": label, "type": kind, "lat": lat, "lng": lng, "ward": ward,
             "from": iso(frm), "to": iso(to), "org_id": org_id}
        addresses.append(a)
        return a

    def rel(a, b, kind, note=""):
        rels.append({"from": a["id"], "to": b["id"], "type": kind, "note": note})

    for i in range(100):
        fid = f"F{i+1:03d}"
        level = level_list[i]
        ward = wchoice(wards, [w["deprivation_weight"] for w in wards])
        eg = wchoice(eg_keys, eg_w)
        (_, eth_label, langs, fem, mal, girls, boys, surn) = ETHNIC_GROUPS[eg]

        # Mixed heritage: White British mother + Black Caribbean father
        if eg == "MWBC":
            m_grp, f_grp = ETHNIC_GROUPS["WBRI"], ETHNIC_GROUPS["BCRB"]
        else:
            m_grp = f_grp = ETHNIC_GROUPS[eg]
        mother_eth = m_grp[1]
        father_eth = f_grp[1]
        surname_m = R.choice(m_grp[7])
        surname_f = R.choice(f_grp[7]) if (eg == "MWBC" or R.random() < 0.6) else surname_m
        language = langs[0] if len(langs) == 1 else wchoice(langs, [5] + [2] * (len(langs) - 1))
        interpreter = language != "English" and R.random() < 0.55

        # Themes / needs profile
        theme_w = {"domestic_abuse": 26, "mental_health": 26, "housing": 22, "financial": 18,
                   "education": 16, "neglect_health": 12, "adolescent": 8, "substance": 9}
        n_themes = wchoice([1, 2, 3], [3, 5, 3])
        themes = []
        while len(themes) < n_themes:
            t = wchoice(list(theme_w), list(theme_w.values()))
            if t not in themes:
                themes.append(t)
        if level in ("Child Protection (MACPT)", "Looked After") and "domestic_abuse" not in themes and R.random() < 0.5:
            themes.append("domestic_abuse")

        # Housing / home address
        tenure = wchoice(["Council tenant", "Housing association", "Private rented", "Temporary accommodation",
                          "Owner occupier", "Living with relatives"], [30, 20, 22, 14, 7, 7])
        if "housing" in themes and R.random() < 0.6:
            tenure = "Temporary accommodation"
        if tenure == "Temporary accommodation":
            if R.random() < 0.6:
                ta = R.choice(ta_in)
                home_lat, home_lng = jitter(ta["lat"], ta["lng"], 0.0004)
                home_ward = ta["ward"]
            else:
                ta = R.choice(ta_out)
                home_lat, home_lng = jitter(ta["lat"], ta["lng"], 0.0006)
                home_ward = ta["ward"]
            home_label = f"{R.randint(1, 48)} {ta['name']}"
            home = add_address(home_label, "Temporary accommodation", home_lat, home_lng, home_ward,
                               frm=rdate(TODAY - timedelta(days=500), TODAY - timedelta(days=30)), org_id=ta["id"])
            # a previous settled address in borough
            prev = add_address(f"{R.randint(2, 180)} {R.choice(STREETS)}", "Previous address",
                               *jitter(ward["lat"], ward["lng"]), ward["name"],
                               frm=rdate(date(2019, 1, 1), date(2023, 6, 1)), to=TODAY - timedelta(days=R.randint(200, 700)))
        else:
            home_lat, home_lng = jitter(ward["lat"], ward["lng"])
            home_ward = ward["name"]
            home = add_address(f"{R.randint(2, 220)} {R.choice(STREETS)}", "Family home", home_lat, home_lng,
                               home_ward, frm=rdate(date(2015, 1, 1), date(2025, 6, 1)))
            prev = None

        gp = near_pick(gps, home_lat if tenure != "Temporary accommodation" or home_ward in ward_by_name else ward["lat"],
                       home_lng if tenure != "Temporary accommodation" or home_ward in ward_by_name else ward["lng"])
        hub = nearest(hubs, ward["lat"], ward["lng"])

        # Adults
        lone_father = R.random() < 0.06
        m_age = R.randint(19, 46)
        mother = make_person(fid, R.choice(m_grp[3]), surname_m, "F", dob_for_age(m_age), mother_eth,
                             language if eg != "MWBC" else "English", "Mother", not lone_father,
                             home["id"] if not lone_father else None, gp_id=gp["id"])
        father_status = "absent_unknown" if R.random() < 0.13 else ("household" if R.random() < 0.45 else "separate")
        if lone_father:
            father_status = "household"
        father = None
        if father_status != "absent_unknown" or R.random() < 0.5:
            father = make_person(fid, R.choice(f_grp[4]), surname_f, "M", dob_for_age(m_age + R.randint(-2, 8)),
                                 father_eth, language if eg != "MWBC" else "English", "Father",
                                 father_status == "household", None, gp_id=gp["id"] if father_status == "household" else None)
            if father_status == "household":
                father["address_id"] = home["id"]
            elif father_status == "separate":
                fw = R.choice(wards)
                fa = add_address(f"{R.randint(2, 220)} {R.choice(STREETS)}", "Father's home",
                                 *jitter(fw["lat"], fw["lng"]), fw["name"])
                father["address_id"] = fa["id"]
                father["gp_id"] = near_pick(gps, fw["lat"], fw["lng"])["id"]
            else:
                father["role"] = "Father (whereabouts unknown)"
        if lone_father:
            mother["role"] = "Mother (non-resident)"
            mw = R.choice(wards)
            mother["address_id"] = add_address(f"{R.randint(2, 220)} {R.choice(STREETS)}", "Mother's home",
                                               *jitter(mw["lat"], mw["lng"]), mw["name"])["id"]

        partner = None
        if father_status != "household" and not lone_father and R.random() < 0.3:
            p_grp = ETHNIC_GROUPS[wchoice(eg_keys, eg_w)]
            if p_grp[3] is None:
                p_grp = ETHNIC_GROUPS["BCRB"]
            partner = make_person(fid, R.choice(p_grp[4]), R.choice(p_grp[7]), "M",
                                  dob_for_age(m_age + R.randint(-3, 10)), p_grp[1], "English",
                                  "Mother's partner", True, home["id"], gp_id=gp["id"])
            rel(mother, partner, "Partner", "Moved in " + rdate(TODAY - timedelta(days=700), TODAY - timedelta(days=40)).strftime("%b %Y"))
        if father and mother:
            rel(mother, father, "Partner" if father_status == "household" else "Ex-partner")

        # Children
        n_kids = wchoice([1, 2, 3, 4, 5], [28, 35, 22, 11, 4])
        need_teen = "adolescent" in themes
        need_baby = "mental_health" in themes and R.random() < 0.5
        ages = []
        oldest_cap = max(0, min(17, m_age - 17))
        for k in range(n_kids):
            ages.append(R.randint(0, max(0, oldest_cap)))
        if need_teen and oldest_cap >= 12:
            ages[0] = R.randint(12, min(17, oldest_cap))
        if need_baby:
            ages[-1] = 0
        ages.sort(reverse=True)
        kids = []
        for a in ages:
            sex = R.choice("MF")
            first = R.choice(girls if sex == "F" else boys)
            unused = [n for n in (girls if sex == "F" else boys) if n not in {k["first_name"] for k in kids}]
            if first in {k["first_name"] for k in kids} and unused:
                first = R.choice(unused)
            last = surname_f if (father and R.random() < 0.6) else surname_m
            child_eth = eth_label if eg != "MWBC" else "Mixed White & Black Caribbean"
            c = make_person(fid, first, last, sex, dob_for_age(a), child_eth, language, "Child", True,
                            home["id"], gp_id=gp["id"])
            if 2 <= a <= 4:
                c["school_id"] = near_pick(nurs, home_lat, home_lng)["id"] if R.random() < 0.75 else None
            elif 4 < a <= 10 or (a == 4 and R.random() < 0.5):
                c["school_id"] = near_pick(prim, ward["lat"], ward["lng"])["id"]
            elif a >= 11:
                c["school_id"] = near_pick(sec, ward["lat"], ward["lng"])["id"]
            if a >= 4:
                c["send"] = wchoice([None, "SEN Support", "EHCP"], [76, 18, 6])
            if R.random() < 0.35:
                c["conditions"] = R.sample(CONDITIONS, R.choice([1, 1, 2]))
            if c["school_id"] and a >= 5:
                base = R.gauss(93, 4.5)
                if "education" in themes or "adolescent" in themes:
                    base -= R.uniform(6, 25)
                if "housing" in themes and tenure == "Temporary accommodation":
                    base -= R.uniform(2, 9)
                c["attendance_pct"] = round(max(22, min(100, base)), 1)
            kids.append(c)
            rel(mother, c, "Parent" if not lone_father else "Parent (non-resident)")
            if father:
                rel(father, c, "Parent")
            if partner:
                rel(partner, c, "Step-parent / mother's partner")
        for a_i in range(len(kids)):
            for b_i in range(a_i + 1, len(kids)):
                rel(kids[a_i], kids[b_i], "Sibling")

        # Extended family
        extended = []
        if R.random() < 0.75:
            gm_w = R.choice(wards)
            gm_eth = mother_eth
            gname = R.choice(m_grp[3]) if m_grp[3] else "Grace"
            gm = make_person(fid, gname, surname_m, "F", dob_for_age(m_age + R.randint(20, 30)), gm_eth,
                             language if eg != "MWBC" else "English", "Maternal grandmother", False, None)
            gm_addr = add_address(f"{R.randint(2, 220)} {R.choice(STREETS)}", "Grandparent's home",
                                  *jitter(gm_w["lat"], gm_w["lng"]), gm_w["name"])
            gm["address_id"] = gm_addr["id"]
            for c in kids:
                rel(gm, c, "Grandparent")
            rel(gm, mother, "Parent")
            extended.append(gm)
        if father and R.random() < 0.4:
            gf_w = R.choice(wards)
            gf = make_person(fid, R.choice(f_grp[4]), surname_f, "M", dob_for_age(m_age + R.randint(24, 34)), father_eth,
                             "English", "Paternal grandfather", False, None)
            gf["address_id"] = add_address(f"{R.randint(2, 220)} {R.choice(STREETS)}", "Grandparent's home",
                                           *jitter(gf_w["lat"], gf_w["lng"]), gf_w["name"])["id"]
            for c in kids:
                rel(gf, c, "Grandparent")
            rel(gf, father, "Parent")
            extended.append(gf)
        if R.random() < 0.45:
            au_w = R.choice(wards)
            au = make_person(fid, R.choice(m_grp[3]) if m_grp[3] else "Sarah", surname_m if R.random() < 0.5 else R.choice(m_grp[7]),
                             "F", dob_for_age(m_age + R.randint(-6, 8)), mother_eth, "English", "Maternal aunt", False, None)
            au["address_id"] = add_address(f"{R.randint(2, 220)} {R.choice(STREETS)}", "Aunt's home",
                                           *jitter(au_w["lat"], au_w["lng"]), au_w["name"])["id"]
            for c in kids:
                rel(au, c, "Aunt")
            rel(au, mother, "Sibling")
            extended.append(au)

        adults = [p for p in [mother, father, partner] if p]
        hh_adults = [p for p in adults if p["household"]]
        hh_kids = kids

        # Lead worker by level
        team_service = {
            "Emerging (not open)": None, "Universal Early Support": "Family Help",
            "Family Help (Targeted)": "Family Help", "Family Help (s17 CIN)": "Family Help",
            "Child Protection (MACPT)": "MACPT", "Looked After": "MACPT",
            "Closed - post-closure monitoring": None}[level]
        if level in ("Family Help (Targeted)", "Family Help (s17 CIN)") and "adolescent" in themes and R.random() < 0.7:
            team_service = "Adolescent Safeguarding"
        lead = R.choice(by_service[team_service]) if team_service else None

        # ---------------------------------------------------------------- Episodes
        fam_eps = []

        def add_ep(etype, start, end, start_reason, end_reason, src=None, worker=None, assess=None):
            e = {"id": ids.next("EP"), "family_id": fid, "type": etype, "start": iso(start), "end": iso(end),
                 "start_reason": start_reason, "end_reason": end_reason, "referral_source": src,
                 "worker_id": worker["id"] if worker else None, "assessment_days": assess,
                 "child_ids": [c["id"] for c in hh_kids]}
            episodes.append(e)
            fam_eps.append(e)
            return e

        def add_ref(d, src, outcome, rereferral=False):
            referrals.append({"id": ids.next("RF"), "family_id": fid, "date": iso(d), "source": src,
                              "outcome": outcome, "re_referral": rereferral})

        def src_for(themes_):
            m = {"domestic_abuse": "Police", "education": "School", "adolescent": "Police", "mental_health": "Health",
                 "neglect_health": "Health", "housing": "Housing", "financial": "LA services", "substance": "Health"}
            if R.random() < 0.65:
                return m[R.choice(themes_)]
            return wchoice(REFERRAL_SOURCES, [22, 24, 18, 8, 10, 12, 6])

        def assess_days():
            return int(max(8, min(80, R.gauss(33, 12))))

        level_since = None
        opened = None
        closed = None
        prior_cp = R.random() < (0.35 if level in ("Child Protection (MACPT)", "Looked After") else 0.1)

        # earlier NFA contacts
        for _ in range(wchoice([0, 1, 2], [55, 32, 13])):
            add_ref(rdate(PROGRAMME_START - timedelta(days=200), TODAY - timedelta(days=60)), src_for(themes), "No further action")

        if level == "Emerging (not open)":
            pass
        elif level == "Universal Early Support":
            s = rdate(TODAY - timedelta(days=420), TODAY - timedelta(days=20))
            src = src_for(themes)
            add_ref(s - timedelta(days=R.randint(3, 15)), src, "Early Support")
            add_ep("Universal Early Support", s, None, "Referral", None, src, lead)
            level_since = opened = s
        elif level == "Family Help (Targeted)":
            path = wchoice(["direct", "stepup", "stepdown"], [55, 25, 20])
            s = rdate(TODAY - timedelta(days=400), TODAY - timedelta(days=15))
            src = src_for(themes)
            if path == "direct":
                add_ref(s - timedelta(days=R.randint(3, 15)), src, "Family Help (Targeted)")
                add_ep("Family Help (Targeted)", s, None, "Referral", None, src, lead)
                opened = s
            elif path == "stepup":
                s0 = s - timedelta(days=R.randint(60, 220))
                add_ref(s0 - timedelta(days=7), src, "Early Support")
                add_ep("Universal Early Support", s0, s, "Referral", "Stepped up", src, lead)
                add_ep("Family Help (Targeted)", s, None, "Step-up", None, src, lead)
                opened = s0
            else:
                s0 = s - timedelta(days=R.randint(90, 300))
                add_ref(s0 - timedelta(days=7), src, "Family Help (s17 CIN)")
                add_ep("Family Help (s17 CIN)", s0, s, "Referral", "Stepped down", src, lead, assess_days())
                add_ep("Family Help (Targeted)", s, None, "Step-down", None, src, lead)
                opened = s0
            level_since = s
        elif level == "Family Help (s17 CIN)":
            path = wchoice(["direct", "stepup", "stepdown"], [50, 32, 18])
            s = rdate(TODAY - timedelta(days=420), TODAY - timedelta(days=15))
            src = src_for(themes)
            if path == "direct":
                add_ref(s - timedelta(days=R.randint(3, 15)), src, "Family Help (s17 CIN)")
                add_ep("Family Help (s17 CIN)", s, None, "Referral", None, src, lead, assess_days())
                opened = s
            elif path == "stepup":
                s0 = s - timedelta(days=R.randint(60, 240))
                add_ref(s0 - timedelta(days=7), src, "Family Help (Targeted)")
                add_ep("Family Help (Targeted)", s0, s, "Referral", "Stepped up", src, lead)
                add_ep("Family Help (s17 CIN)", s, None, "Step-up", None, src, lead, assess_days())
                opened = s0
            else:
                s0 = s - timedelta(days=R.randint(120, 300))
                add_ref(s0 - timedelta(days=7), src, "Child Protection")
                add_ep("Child Protection (MACPT)", s0, s, "Referral", "Stepped down", src,
                       R.choice(by_service["MACPT"]), assess_days())
                add_ep("Family Help (s17 CIN)", s, None, "Step-down", None, src, lead, None)
                opened = s0
                prior_cp = True
            level_since = s
        elif level == "Child Protection (MACPT)":
            path = wchoice(["direct", "stepup"], [50, 50])
            s = rdate(TODAY - timedelta(days=380), TODAY - timedelta(days=10))
            src = src_for(themes)
            if path == "direct":
                add_ref(s - timedelta(days=R.randint(3, 15)), src, "Child Protection")
                add_ep("Child Protection (MACPT)", s, None, "Referral", None, src, lead, assess_days())
                opened = s
            else:
                s0 = s - timedelta(days=R.randint(60, 260))
                add_ref(s0 - timedelta(days=7), src, "Family Help (s17 CIN)")
                add_ep("Family Help (s17 CIN)", s0, s, "Referral", "Stepped up", src,
                       R.choice(by_service["Family Help"]), assess_days())
                add_ep("Child Protection (MACPT)", s, None, "Step-up", None, src, lead, None)
                opened = s0
            level_since = s
        elif level == "Looked After":
            s = rdate(TODAY - timedelta(days=420), TODAY - timedelta(days=20))
            s0 = s - timedelta(days=R.randint(90, 260))
            src = src_for(themes)
            add_ref(s0 - timedelta(days=7), src, "Child Protection")
            add_ep("Child Protection (MACPT)", s0, s, "Referral", "Stepped up", src, lead, assess_days())
            add_ep("Looked After", s, None, "Step-up", None, src, lead, None)
            opened = s0
            level_since = s
        else:  # Closed
            etype = wchoice(["Family Help (Targeted)", "Family Help (s17 CIN)", "Universal Early Support"], [50, 30, 20])
            end = rdate(TODAY - timedelta(days=330), TODAY - timedelta(days=20))
            s = end - timedelta(days=R.randint(90, 330))
            src = src_for(themes)
            add_ref(s - timedelta(days=7), src, etype if etype != "Universal Early Support" else "Early Support")
            w = R.choice(by_service["Family Help"])
            reason = wchoice(["Closed - outcomes met", "Closed - family disengaged", "Closed - moved out of borough"],
                             [72, 20, 8])
            add_ep(etype, s, end, "Referral", reason, src, w,
                   assess_days() if etype == "Family Help (s17 CIN)" else None)
            opened, closed, level_since = s, end, end
            lead = None
            # re-referral after closure for some
            if R.random() < 0.18:
                rr = end + timedelta(days=R.randint(20, 160))
                if rr < TODAY:
                    add_ref(rr, src_for(themes), "No further action", rereferral=True)

        # mark re-referrals: referral within 12 months of a prior referral/episode end
        fam_refs = sorted([r for r in referrals if r["family_id"] == fid], key=lambda r: r["date"])
        for a_i in range(1, len(fam_refs)):
            d1 = date.fromisoformat(fam_refs[a_i - 1]["date"])
            d2 = date.fromisoformat(fam_refs[a_i]["date"])
            if (d2 - d1).days <= 365:
                fam_refs[a_i]["re_referral"] = True

        # Children legal status
        for c in hh_kids:
            if level == "Family Help (s17 CIN)":
                c["legal_status"] = "Child in Need"
            elif level == "Child Protection (MACPT)":
                c["legal_status"] = "Child Protection Plan"
                c["cp_category"] = wchoice(["Neglect", "Emotional abuse", "Physical abuse", "Sexual abuse"], [45, 40, 11, 4])
            elif level == "Looked After":
                c["legal_status"] = "Looked After (s20/s31)"
        if level == "Looked After":
            plc = wchoice(["Kinship care", "Foster care", "Residential"], [40, 46, 14])
            for c in hh_kids:
                c["placement"] = plc
                c["household"] = False
                if plc == "Kinship care" and extended:
                    carer = extended[0]
                    c["address_id"] = carer["address_id"]
                    rel(carer, c, "Kinship carer")
                elif plc == "Foster care":
                    fw = R.choice(wards)
                    c["address_id"] = add_address("Foster placement (address restricted)", "Placement",
                                                  *jitter(fw["lat"], fw["lng"], 0.01), fw["name"])["id"]
                else:
                    c["address_id"] = add_address("Residential placement (Kent)", "Placement",
                                                  51.3900 + R.uniform(-0.02, 0.02), 0.2900 + R.uniform(-0.05, 0.05),
                                                  "Out of borough")["id"]

        # FGDM
        fgdm = None
        if level in ("Family Help (s17 CIN)", "Child Protection (MACPT)", "Looked After") or \
                (level == "Family Help (Targeted)" and R.random() < 0.35):
            offered = rdate(level_since or opened, TODAY) if (level_since or opened) else None
            took = R.random() < 0.62
            fgdm = {"offered": iso(offered), "held": iso(offered + timedelta(days=R.randint(14, 45))) if took and offered
                    and offered + timedelta(days=45) < TODAY else None,
                    "coordinator_id": R.choice(by_service["FGDM"])["id"]}

        # Worker allocations (for worker changes / handovers)
        if opened:
            n_changes = wchoice([0, 1, 2, 3], [42, 33, 18, 7])
            cur = opened
            span = ((closed or TODAY) - opened).days
            pool = by_service[team_service] if team_service else by_service["Family Help"]
            workers = R.sample(staff[:14], n_changes) + ([lead] if lead else [R.choice(pool)])
            for k, w in enumerate(workers):
                end = None if k == len(workers) - 1 else cur + timedelta(days=max(20, span // (n_changes + 1)))
                allocations.append({"family_id": fid, "staff_id": w["id"], "from": iso(cur),
                                    "to": iso(end) if end else iso(closed)})
                if end:
                    cur = end
        handovers = len([a for a in allocations if a["family_id"] == fid]) - 1 + max(0, len(fam_eps) - 1)

        # ---------------------------------------------------------------- Events
        intensity = {
            "Emerging (not open)": ((4, 9), (0, 2)),
            "Universal Early Support": ((1, 4), (1, 3)),
            "Family Help (Targeted)": ((2, 6), (2, 5)),
            "Family Help (s17 CIN)": ((2, 6), (3, 6)),
            "Child Protection (MACPT)": ((3, 8), (4, 8)),
            "Looked After": ((1, 3), (4, 8)),
            "Closed - post-closure monitoring": ((0, 3), (3, 6)),
        }[level]
        escalating = level in ("Universal Early Support", "Family Help (Targeted)", "Closed - post-closure monitoring") \
            and R.random() < 0.28
        n_recent = R.randint(*intensity[0]) + (R.randint(3, 5) if escalating else 0)
        n_hist = R.randint(*intensity[1])

        pool_types = []
        for t in themes:
            pool_types += THEMES[t]

        def person_for(code):
            kind = EVENT_TYPES[code][3]
            age_rng = EVENT_TYPES[code][4]
            if kind == "mother":
                return mother if (kids and age_on(date.fromisoformat(kids[-1]["dob"])) <= 1) else None
            if kind == "adult":
                cand = [a for a in adults if a["household"]] or adults
                if code in ("POL_DA", "POL_ARREST", "HLT_SUBSTANCE"):
                    men = [a for a in adults if a["sex"] == "M"]
                    if men and R.random() < 0.7:
                        return R.choice(men)
                if code in ("HSG_ARREARS", "HSG_NOSP", "HSG_HOMELESS", "HSG_TA", "HSG_TA_MOVE", "WEL_LIFT"):
                    return mother if mother["household"] else cand[0]
                return R.choice(cand)
            cand = [c for c in kids if age_rng[0] <= age_on(date.fromisoformat(c["dob"])) <= age_rng[1]]
            return R.choice(cand) if cand else None

        def detail_for(code, p):
            if code == "HSG_ARREARS":
                return f"Arrears £{R.randint(9, 48) * 50:,} ({R.randint(8, 19)} weeks)"
            if code == "EDU_ABSENCE":
                return f"Attendance {p.get('attendance_pct') or round(R.uniform(78, 89.9), 1)}% this term"
            if code == "EDU_SEVERE":
                return f"Attendance {round(R.uniform(28, 49.9), 1)}% this term"
            if code == "EDU_LATE":
                return f"Late {R.randint(6, 19)} times in last 4 weeks"
            if code == "POL_DA":
                return wchoice(["Verbal argument, children present", "Assault reported, partner arrested",
                                "Third-party call, no crime recorded", "Breach of non-molestation order"], [4, 3, 3, 2])
            if code == "WEL_SANCTION":
                return wchoice(["UC sanction - missed commitment", "Benefit cap applied (-£" + str(R.randint(30, 90)) + "/wk)"], [1, 1])
            if code == "WEL_LIFT":
                return f"Monthly shortfall £{R.randint(80, 640)}"
            if code == "HLT_IMMS":
                return wchoice(["MMR1 overdue", "12-month boosters overdue", "Pre-school booster overdue", "6-in-1 dose 3 overdue"], [1, 1, 1, 1])
            if code == "HSG_TA_MOVE":
                return "Moved to " + R.choice(TA_OUT_BOROUGH)[1]
            if code == "HLT_AE":
                return wchoice(["Head injury - fall", "Burn (minor)", "Fracture - wrist", "Ingestion of medication"], [3, 2, 2, 1])
            if code == "POL_EFH":
                return wchoice(["Found with older peers in county lines location", "Suspected criminal exploitation",
                                "Stop & search - cannabis, unexplained cash", "Online grooming concern"], [2, 2, 2, 1])
            if code == "POL_MISSING":
                return f"Missing overnight, returned after {R.randint(8, 40)} hrs"
            return ""

        def add_event(code, d):
            p = person_for(code)
            if p is None:
                return
            label, domain, source, _, _ = EVENT_TYPES[code]
            events.append({"id": ids.next("E", 5), "family_id": fid, "person_id": p["id"], "date": iso(d),
                           "type": code, "label": label, "domain": domain, "source": source,
                           "detail": detail_for(code, p)})

        for _ in range(n_recent):
            if escalating and R.random() < 0.6:
                d = rdate(TODAY - timedelta(days=45), TODAY - timedelta(days=1))
            else:
                d = rdate(TODAY - timedelta(days=180), TODAY - timedelta(days=1))
            add_event(R.choice(pool_types), d)
        for _ in range(n_hist):
            hstart = PROGRAMME_START - timedelta(days=60)
            hend = TODAY - timedelta(days=181)
            if opened and R.random() < 0.6:  # cluster around referral
                hstart, hend = opened - timedelta(days=150), min(opened + timedelta(days=30), hend)
            add_event(R.choice(pool_types), rdate(hstart, hend))
        if tenure == "Temporary accommodation":
            add_event("HSG_TA", date.fromisoformat(home["from"]))
        # attendance-driven signals
        for c in kids:
            if c["attendance_pct"] is not None and c["attendance_pct"] < 90 and R.random() < 0.8:
                code = "EDU_SEVERE" if c["attendance_pct"] < 50 else "EDU_ABSENCE"
                d = rdate(TODAY - timedelta(days=80), TODAY - timedelta(days=3))
                events.append({"id": ids.next("E", 5), "family_id": fid, "person_id": c["id"], "date": iso(d),
                               "type": code, "label": EVENT_TYPES[code][0], "domain": "Education",
                               "source": EVENT_TYPES[code][2], "detail": f"Attendance {c['attendance_pct']}% this term"})

        # ---------------------------------------------------------------- Actions
        fam_events = sorted([e for e in events if e["family_id"] == fid], key=lambda e: e["date"])
        recent_events = [e for e in fam_events if (TODAY - date.fromisoformat(e["date"])).days <= 180]
        if level == "Emerging (not open)":
            n_link = 0
        elif level.startswith("Closed"):
            n_link = 0
        else:
            share = 0.75 if level in ("Child Protection (MACPT)", "Looked After") else 0.5
            if escalating:
                share = 0.25
            n_link = int(round(len(recent_events) * share))
        linked = R.sample(recent_events, min(n_link, len(recent_events)))
        for e in linked:
            make_action(actions, staff, by_service, fid, e, lead, people_index=None)
        # generic plan actions for open families
        if level not in ("Emerging (not open)",):
            n_gen = {"Universal Early Support": 1, "Family Help (Targeted)": 2, "Family Help (s17 CIN)": 2,
                     "Child Protection (MACPT)": 3, "Looked After": 2, "Closed - post-closure monitoring": 2}[level]
            for _ in range(n_gen):
                make_generic_action(actions, staff, by_service, fid, level, lead, kids, adults, fgdm,
                                    closed=closed, start=level_since or opened)

        # Lived experience feedback
        if opened:
            feedback.append({"family_id": fid, "stage": "Entry", "date": iso(opened + timedelta(days=14)),
                             "score": wchoice([1, 2, 3, 4, 5], [5, 15, 35, 30, 15])})
        if closed:
            feedback.append({"family_id": fid, "stage": "Closure", "date": iso(closed),
                             "score": wchoice([1, 2, 3, 4, 5], [3, 7, 20, 40, 30])})
            if (TODAY - closed).days > 182:
                feedback.append({"family_id": fid, "stage": "6-month follow-up",
                                 "date": iso(closed + timedelta(days=183)),
                                 "score": wchoice([1, 2, 3, 4, 5], [5, 10, 25, 35, 25])})

        # Involved professionals (derived links shown on the network)
        families.append({
            "id": fid, "ref": f"FF-{fid[1:]}", "name": f"{surname_m} family" if surname_m == surname_f or not father
            else f"{surname_m} / {surname_f} family",
            "ward": home_ward if home_ward in ward_by_name else ward["name"],
            "home_ward_label": home_ward, "address_id": home["id"], "previous_address_id": prev["id"] if prev else None,
            "lat": home_lat, "lng": home_lng, "tenure": tenure, "level": level,
            "level_since": iso(level_since), "opened": iso(opened), "closed": iso(closed),
            "lead_worker_id": lead["id"] if lead else None,
            "team": lead["team"] if lead else None, "ethnicity": eth_label, "language": language,
            "interpreter": interpreter, "themes": themes, "prior_cp": prior_cp, "fgdm": fgdm,
            "gp_id": gp["id"], "family_hub_id": hub["id"], "handovers": max(0, handovers),
            "harm_type": "Extra-familial" if "adolescent" in themes else "Intra-familial",
            "consent": wchoice(["Consent given", "Consent given", "Consent given", "Statutory - no consent needed",
                                "Consent not sought"], [1, 1, 1, 1, 1]) if level != "Emerging (not open)" else "Not yet sought",
            "member_ids": [p["id"] for p in [mother, father, partner] + kids + extended if p],
        })

    # ------------------------------------------------------------------ Cross-family links
    cross = []
    fam_by_id = {f["id"]: f for f in families}

    def pid(pid_):
        return next(p for p in people if p["id"] == pid_)

    # 1. Fathers with children in two households (father of one family = ex-partner in another)
    fathers = [p for p in people if p["role"] == "Father" and p["sex"] == "M"]
    R.shuffle(fathers)
    for k in range(4):
        fa = fathers[k]
        other = R.choice([f for f in families if f["id"] not in fa["family_ids"]])
        other_kids = [pid(x) for x in other["member_ids"] if pid(x)["role"] == "Child"]
        other_mother = next((pid(x) for x in other["member_ids"] if pid(x)["role"].startswith("Mother")), None)
        if not other_kids or not other_mother:
            continue
        fa["family_ids"].append(other["id"])
        other["member_ids"].append(fa["id"])
        rel(fa, other_mother, "Ex-partner", "Cross-family link: identified by data matching (NHS no. + DOB)")
        c = other_kids[-1]
        rel(fa, c, "Parent", "Half-sibling link across households")
        cross.append({"person_id": fa["id"], "families": list(fa["family_ids"]), "kind": "Parent in two households"})
        # a DA flag following the person into the second family
        if R.random() < 0.75:
            d = rdate(TODAY - timedelta(days=150), TODAY - timedelta(days=5))
            events.append({"id": ids.next("E", 5), "family_id": other["id"], "person_id": fa["id"], "date": iso(d),
                           "type": "POL_DA", "label": EVENT_TYPES["POL_DA"][0], "domain": "Police",
                           "source": EVENT_TYPES["POL_DA"][2],
                           "detail": "Incident at second address - same perpetrator known to " + fa["family_ids"][0]})
    # 2. Mother's partner known in another family (serial-partner DA pattern)
    partners = [p for p in people if p["role"] == "Mother's partner"]
    for pa in partners[:3]:
        other = R.choice([f for f in families if f["id"] not in pa["family_ids"]])
        other_mother = next((pid(x) for x in other["member_ids"] if pid(x)["role"].startswith("Mother")), None)
        if not other_mother:
            continue
        pa["family_ids"].append(other["id"])
        other["member_ids"].append(pa["id"])
        rel(pa, other_mother, "Ex-partner", "Previous relationship - DA history recorded in " + other["ref"])
        d = rdate(TODAY - timedelta(days=600), TODAY - timedelta(days=200))
        events.append({"id": ids.next("E", 5), "family_id": other["id"], "person_id": pa["id"], "date": iso(d),
                       "type": "POL_DA", "label": EVENT_TYPES["POL_DA"][0], "domain": "Police",
                       "source": EVENT_TYPES["POL_DA"][2], "detail": "Historic incident, perpetrator now in household of "
                       + fam_by_id[pa["family_ids"][0]]["ref"]})
        cross.append({"person_id": pa["id"], "families": list(pa["family_ids"]), "kind": "Partner with DA history in another family"})
    # 3. Shared grandmother: two mothers who are sisters
    gms = [p for p in people if p["role"] == "Maternal grandmother"]
    for gm in gms[:3]:
        other = R.choice([f for f in families if f["id"] not in gm["family_ids"]])
        other_mother = next((pid(x) for x in other["member_ids"] if pid(x)["role"].startswith("Mother")), None)
        if not other_mother:
            continue
        gm["family_ids"].append(other["id"])
        other["member_ids"].append(gm["id"])
        rel(gm, other_mother, "Parent", "Sister households - potential kinship / FGDM network")
        for x in other["member_ids"]:
            if pid(x)["role"] == "Child":
                rel(gm, pid(x), "Grandparent")
        cross.append({"person_id": gm["id"], "families": list(gm["family_ids"]), "kind": "Shared grandparent (kinship network)"})

    # ------------------------------------------------------------------ Data sources
    ev_by_source = {}
    for e in events:
        ev_by_source[e["source"]] = ev_by_source.get(e["source"], 0) + 1
    data_sources = [
        ("Liquidlogic (case records & episodes)", "Children's Services", "RBG Children's Services", "Daily", 1, "In place", 99.2),
        ("Early Help Module (EHM)", "Children's Services", "RBG Children's Services", "Daily", 1, "In place", 98.6),
        ("Tenancy & Revenue (Northgate)", "Housing", "RBG Housing", "Daily", 1, "In place", 94.1),
        ("TA Management System", "Housing", "RBG Housing Options", "Daily", 1, "In place", 91.8),
        ("Housing Options (Jigsaw)", "Housing", "RBG Housing Options", "Weekly", 1, "Draft", 89.5),
        ("School MIS / Education Management System", "Education", "RBG Education & Schools", "Daily", 1, "In place", 96.7),
        ("School DSL / MASH", "Education", "Schools via MASH", "Real time", 1, "In place", 92.3),
        ("MET Police (CRIS / Operation Encompass)", "Police", "Metropolitan Police", "Real time", 2, "In place", 86.4),
        ("MET Police (Merlin)", "Police", "Metropolitan Police", "Daily", 2, "Draft", 84.0),
        ("DWP / Jobcentre Plus", "Welfare", "Department for Work & Pensions", "Monthly", 2, "Draft", 81.2),
        ("LIFT (Policy in Practice)", "Welfare", "RBG Financial Inclusion", "Monthly", 2, "In place", 93.5),
        ("GP / Child Health Information System", "Health", "SEL ICB / CHIS", "Weekly", 2, "Draft", 88.9),
        ("GP / Oxleas NHS", "Health", "Oxleas NHS FT / SEL ICB", "Weekly", 2, "Not started", 79.4),
        ("Oxleas Perinatal", "Health", "Oxleas NHS FT", "Weekly", 2, "Not started", 80.1),
        ("NHS A&E (Queen Elizabeth Hospital)", "Health", "Lewisham & Greenwich NHS Trust", "Daily", 2, "Draft", 83.7),
        ("0-19 Health Service (SystmOne)", "Health", "0-19 Health Service", "Weekly", 2, "Draft", 90.2),
        ("CAMHS (Oxleas)", "Health", "Oxleas NHS FT", "Weekly", 2, "Not started", 82.5),
        ("Drug & Alcohol Service", "Health", "Commissioned provider", "Monthly", 2, "Not started", 77.8),
        ("MET Police / Adolescent Safeguarding", "Police", "Met Police / RBG", "Weekly", 2, "Draft", 85.0),
        ("Liquidlogic (LCS)", "Children's Services", "RBG MASH (contacts)", "Real time", 1, "In place", 99.0),
        ("Family Hubs attendance", "Early Years", "Best Start Family Hubs", "Weekly", 1, "In place", 95.5),
        ("HR & Payroll (workforce)", "Workforce", "RBG HR", "Monthly", 1, "In place", 100.0),
    ]
    sources = []
    for k, (n, dom, owner, freq, phase, dsa, match) in enumerate(data_sources):
        lag = {"Real time": 0, "Daily": 1, "Weekly": R.randint(2, 6), "Monthly": R.randint(8, 27)}[freq]
        sources.append({"id": f"DS{k+1:02d}", "name": n, "domain": dom, "owner": owner, "refresh": freq,
                        "phase": phase, "dsa_status": dsa, "match_rate": match,
                        "last_refresh": iso(TODAY - timedelta(days=lag)), "signals": ev_by_source.get(n, 0)})

    return {
        "meta": {"today": iso(TODAY), "programme_start": iso(PROGRAMME_START), "rollout": iso(ROLLOUT),
                 "seed": seed, "synthetic": True,
                 "note": "Entirely synthetic data generated for prototype purposes. No real individuals."},
        "wards": wards, "orgs": orgs, "staff": staff, "families": families, "people": people,
        "relationships": rels, "addresses": addresses, "events": sorted(events, key=lambda e: e["date"]),
        "episodes": episodes, "referrals": sorted(referrals, key=lambda r: r["date"]), "actions": actions,
        "allocations": allocations, "feedback": feedback, "cross_family_links": cross, "data_sources": sources,
    }


# --------------------------------------------------------------------------
# Actions
# --------------------------------------------------------------------------
ACTION_FOR_EVENT = {
    "POL_DA": ("Domestic Abuse", "Contact victim, complete DASH risk assessment, consider MARAC referral."),
    "POL_ARREST": ("Police", "Share arrest outcome with lead practitioner; review safety plan for children."),
    "POL_EFH": ("Adolescent Safeguarding", "Contextual safeguarding assessment; disruption plan with police."),
    "POL_MISSING": ("Adolescent Safeguarding", "Return home interview within 72 hours; update missing-from-home plan."),
    "HSG_ARREARS": ("Housing", "Tenancy sustainment visit; agree affordable repayment plan and DHP check."),
    "HSG_NOSP": ("Housing", "Pause possession action pending joint review; income maximisation referral."),
    "HSG_HOMELESS": ("Housing", "Prevention duty assessment; explore in-borough options near school."),
    "HSG_TA": ("Housing", "TA welfare check; confirm school travel and GP registration."),
    "HSG_TA_MOVE": ("Housing", "Review suitability of out-of-borough placement; request move back in-borough."),
    "WEL_JOBLOSS": ("Welfare", "Jobcentre work coach referral; check UC claim and childcare support."),
    "WEL_SANCTION": ("Welfare", "Review sanction / cap with DWP; apply for hardship payment."),
    "WEL_LIFT": ("Welfare", "Benefit maximisation check via LIFT; Household Support Fund application."),
    "HLT_IMMS": ("Health", "Health visitor to arrange catch-up immunisations at GP practice."),
    "HLT_AMH": ("Adult Health", "Liaise with GP / Oxleas re: parent mental health and impact on parenting."),
    "HLT_PERINATAL": ("Health", "Joint visit with perinatal team; Family Hub infant feeding and bonding support."),
    "HLT_AE": ("Health", "Review A&E attendance with health visitor / school nurse; check injury pattern."),
    "HLT_HV_MISSED": ("Health", "Re-book developmental review; home visit if second no-access."),
    "HLT_CAMHS": ("Health", "Track CAMHS waiting list; school-based wellbeing support in the interim."),
    "HLT_SUBSTANCE": ("Adult Health", "Substance misuse worker to engage parent; safe storage advice."),
    "EDU_ABSENCE": ("Education", "Attendance support meeting with school; agree attendance plan."),
    "EDU_SEVERE": ("Education", "EWO home visit; multi-agency attendance panel."),
    "EDU_LATE": ("Education", "School DSL to discuss morning routine and barriers with parent."),
    "EDU_SUSP": ("Education", "Reintegration meeting; review SEMH needs and SEND support."),
    "EDU_PEX": ("Education", "Secure alternative provision within 6 days; Virtual School advice."),
    "EDU_CME": ("Education", "Children Missing Education checks; locate child and confirm school place."),
    "EDU_DSL": ("Family Help", "Lead practitioner to follow up DSL concern with family."),
    "SC_MASH": ("Family Help", "Offer early support conversation; signpost to Family Hub."),
}

UPDATES = ["Called parent - agreed home visit next week.", "Visit completed; family engaged well.",
           "No answer at door, letter left.", "Referral sent, awaiting partner response.",
           "Discussed at team meeting; plan updated.", "Parent declined support at this time.",
           "Partner agency confirmed action taken.", "Escalated to team manager.",
           "Joint visit arranged with lead practitioner.", "Documents gathered for application."]


def pick_assignee(staff, by_service, service, lead):
    if service == "Family Help" and lead:
        return lead
    pool = by_service.get(service) or by_service["Family Help"]
    return R.choice(pool)


def _status_and_dates(created):
    age = (TODAY - created).days
    if age > 90:
        status = wchoice(["Complete", "In progress", "Waiting on partner", "Open"], [70, 14, 8, 8])
    elif age > 30:
        status = wchoice(["Complete", "In progress", "Waiting on partner", "Open"], [40, 30, 15, 15])
    else:
        status = wchoice(["Complete", "In progress", "Waiting on partner", "Open"], [10, 35, 15, 40])
    due = created + timedelta(days=R.choice([7, 14, 14, 21, 28, 42]))
    if status != "Complete":
        # live work: most due dates sit in the near future; roughly a fifth slip past due
        due = max(created + timedelta(days=3),
                  TODAY + timedelta(days=R.randint(-18, -1) if R.random() < 0.2 else R.randint(1, 35)))
    return status, due


def make_action(actions, staff, by_service, fid, ev, lead, people_index=None):
    service, desc = ACTION_FOR_EVENT[ev["type"]]
    created = date.fromisoformat(ev["date"]) + timedelta(days=R.randint(0, 6))
    if created > TODAY:
        created = TODAY
    status, due = _status_and_dates(created)
    assignee = pick_assignee(staff, by_service, service, lead)
    sev_red = ev["type"] in ("POL_DA", "POL_EFH", "POL_MISSING", "HSG_NOSP", "HLT_PERINATAL", "EDU_SEVERE",
                             "EDU_PEX", "EDU_CME")
    n_upd = 0 if status == "Open" else R.randint(1, 3)
    upd_dates = sorted(rdate(created, min(TODAY, created + timedelta(days=60))) for _ in range(n_upd))
    actions.append({
        "id": ids.next("T"), "family_id": fid, "target_ids": [ev["person_id"]], "service": service,
        "assignee_id": assignee["id"], "priority": "High" if sev_red else wchoice(["High", "Medium", "Low"], [2, 5, 2]),
        "status": status, "created": iso(created), "due": iso(due), "description": desc,
        "trigger_event_id": ev["id"], "source": "Flag",
        "updates": [{"date": iso(d), "by": assignee["id"], "text": R.choice(UPDATES)} for d in upd_dates],
        "completed": iso(min(TODAY, due - timedelta(days=R.randint(-6, 5)))) if status == "Complete" else None,
        "outcome": wchoice(["Need reduced", "No change", "Need escalated"], [6, 3, 1]) if status == "Complete" else None,
    })


def make_generic_action(actions, staff, by_service, fid, level, lead, kids, adults, fgdm, closed=None, start=None):
    options = [
        ("Family Help", "Review family plan at multi-agency Team Around the Family meeting.", kids + adults),
        ("Family Help", "Update whole-family assessment and outcomes star with family.", adults),
        ("Health", "Health visitor / school nurse health review for all children.", kids),
        ("Education", "Check SEND support plan is in place and reviewed.", kids),
    ]
    if fgdm and not fgdm.get("held"):
        options.append(("FGDM", "Convene Family Group Conference; identify network support and kinship options.", adults))
    if level == "Child Protection (MACPT)":
        options.append(("MACPT", "Core group meeting; review progress against CP plan.", kids))
        options.append(("MACPT", "Statutory visit to children (every 10 working days).", kids))
    if level == "Looked After":
        options.append(("MACPT", "Placement stability review and contact arrangements.", kids))
    if level.startswith("Closed"):
        options = [("Family Help", "6-month post-closure check-in call and feedback survey.", adults),
                   ("Education", "Post-closure attendance check with school.", kids)]
    service, desc, targets = R.choice(options)
    if not targets:
        return
    start = start or (TODAY - timedelta(days=90))
    created = rdate(start, min(TODAY, start + timedelta(days=200)))
    if level.startswith("Closed") and closed:
        created = min(TODAY - timedelta(days=1), closed + timedelta(days=R.randint(10, 150)))
    status, due = _status_and_dates(created)
    assignee = pick_assignee(staff, by_service, service, lead)
    n_upd = 0 if status == "Open" else R.randint(1, 2)
    upd_dates = sorted(rdate(created, min(TODAY, created + timedelta(days=60))) for _ in range(n_upd))
    actions.append({
        "id": ids.next("T"), "family_id": fid,
        "target_ids": [t["id"] for t in R.sample(targets, min(len(targets), R.choice([1, 2])))],
        "service": service, "assignee_id": assignee["id"], "priority": wchoice(["High", "Medium", "Low"], [2, 5, 3]),
        "status": status, "created": iso(created), "due": iso(due), "description": desc,
        "trigger_event_id": None, "source": "Plan",
        "updates": [{"date": iso(d), "by": assignee["id"], "text": R.choice(UPDATES)} for d in upd_dates],
        "completed": iso(min(TODAY, due)) if status == "Complete" else None,
        "outcome": wchoice(["Need reduced", "No change"], [7, 3]) if status == "Complete" else None,
    })


# --------------------------------------------------------------------------
# Output
# --------------------------------------------------------------------------
def write_outputs(data):
    os.makedirs(os.path.join(OUT_DIR, "csv"), exist_ok=True)
    with open(os.path.join(OUT_DIR, "data.js"), "w", encoding="utf-8") as f:
        f.write("/* Families First Data Platform - SYNTHETIC DATA. Generated by generator/generate_data.py */\n")
        f.write("window.FF_DATA = ")
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    for table, rows in data.items():
        if not isinstance(rows, list) or not rows:
            continue
        keys = list(rows[0].keys())
        for r_ in rows:
            for k in r_:
                if k not in keys:
                    keys.append(k)
        with open(os.path.join(OUT_DIR, "csv", f"{table}.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=keys)
            w.writeheader()
            for r_ in rows:
                w.writerow({k: (json.dumps(v) if isinstance(v, (list, dict)) else v) for k, v in r_.items()})


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    d = build(args.seed)
    write_outputs(d)
    print({k: len(v) for k, v in d.items() if isinstance(v, list)})
