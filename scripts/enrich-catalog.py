"""Add sourced educational summaries to exact existing mesh-backed catalog entries."""

import json
import re
from pathlib import Path

MODELS = Path(__file__).resolve().parents[1] / "public" / "models"
OPENSTAX = "https://openstax.org/books/anatomy-and-physiology-2e/pages/"
FIPAT = "https://cdn.dal.ca/content/dam/dalhousie/pdf/library/FIPAT/TA2/FIPAT-TA2-Part-3.pdf"
DIGESTION = "23-6-accessory-organs-in-digestion-the-liver-pancreas-and-gallbladder"
KIDNEY = "25-3-gross-anatomy-of-the-kidney"
REPRO = "27-2-anatomy-and-physiology-of-the-ovarian-reproductive-system"
HEART = "19-1-heart-anatomy"

# IDs and labels are checked against the imported asset before writing.
LESSONS = [
    ("FMA7202 hra-f-602-0", "Gallbladder", DIGESTION, "A sac that stores bile.", "Against the underside of the liver.", "Stores and concentrates bile before releasing it into the small intestine.", "Vesica biliaris"),
    ("FMA7198", "Pancreas", DIGESTION, "A gland with digestive and hormone-producing tissue.", "Across the upper abdomen, mostly behind the stomach.", "Supplies digestive enzymes and bicarbonate to the small intestine, and releases hormones including insulin into the blood.", "Pancreas"),
    ("FMA7148", "Stomach", "23-4-the-stomach", "A muscular organ of the digestive tract.", "Between the esophagus and the duodenum.", "Stores and mixes food and begins protein digestion.", "Gaster"),
    ("FMA15900", "Urinary bladder", "25-2-gross-anatomy-of-urine-transport", "An expandable muscular reservoir.", "In the pelvis, behind the pubic symphysis.", "Stores urine until it is expelled through the urethra.", "Vesica urinaria"),
    ("FMA13889", "Pituitary gland", "17-3-the-pituitary-gland-and-hypothalamus", "An endocrine gland connected to the hypothalamus.", "In the sella turcica at the base of the skull.", "Produces or releases hormones involved in growth, reproduction and water balance.", None),
    ("hra-f-480-0", "Fundus of uterus", REPRO, "The rounded upper portion of the uterus.", "Above the level where the uterine tubes enter the uterus.", "Forms the upper portion of the uterine body.", "Fundus uteri"),
    ("hra-f-479-0", "Body of uterus", REPRO, "The main portion of the uterus.", "Between the upper fundus and lower cervix.", "Contains the cavity where implantation and fetal development occur.", "Corpus uteri"),
    ("hra-f-719-0", "Heart left ventricle", HEART, "The heart chamber that pumps blood into the aorta.", "Below the left atrium, on the left side of the interventricular septum.", "Pumps oxygenated blood into the systemic circulation.", None),
    ("hra-f-721-0", "Heart right ventricle", HEART, "The heart chamber that pumps blood toward the lungs.", "Below the right atrium, on the right side of the interventricular septum.", "Pumps blood into the pulmonary trunk.", None),
]
for side, kidney, adrenal, ovary in [
    ("Left", "FMA7205", "FMA15630", "hra-f-475-0"),
    ("Right", "FMA7204", "FMA15629", "hra-f-476-0"),
]:
    direction = side.lower()
    LESSONS.extend([
        (kidney, f"{side} kidney", KIDNEY, "One of the paired organs that form urine.", f"Behind the abdominal lining, on the {direction} side of the spine.", "Filters blood and regulates water and electrolyte balance.", None),
        (adrenal, f"{side} adrenal gland", "17-6-the-adrenal-glands", "One of the paired adrenal endocrine glands.", f"Immediately above the {direction} kidney.", "Produces hormones including cortisol, aldosterone and epinephrine.", None),
        (ovary, f"{side} ovary", REPRO, "One of the paired ovarian reproductive organs.", f"In the pelvis, to the {direction} of the uterus.", "Produces oocytes and secretes hormones including estrogens and progesterone.", None),
    ])

paths = (MODELS / "catalog.json", MODELS / "female" / "catalog.json")
catalogs = {path: json.loads(path.read_text()) for path in paths}
entries = {entry["id"]: entry for catalog in catalogs.values() for entry in catalog["structures"]}
for ids, name, chapter, description, location, function, latin in LESSONS:
    for identity in ids.split():
        entry = entries[identity]
        if entry["name"].casefold() != name.casefold() or not entry["meshIds"]:
            raise ValueError(f"Unexpected source entry for {identity}: {entry['name']}")
        entry["metadata"].update(description=description, location=location, function=function)
        entry["metadataVerified"] = True
        if latin:
            entry["latin"] = latin
        sources = [{"title": "OpenStax Anatomy and Physiology 2e", "url": OPENSTAX + chapter}]
        if latin:
            sources.append({"title": "FIPAT Terminologia Anatomica, Part III", "url": FIPAT})
        for source in sources:
            if source not in entry["sources"]:
                entry["sources"].append(source)
        if name.endswith(" ovary") or name == "Pancreas":
            entry["secondarySystems"] = ["Endocrine System"]

# Keep HRA's original grouping and node ID while exposing bones in Skeleton.
for entry in catalogs[paths[1]]["structures"]:
    if entry["name"] == "-" or entry.get("labelSource") == "source node":
        entry["labelSource"] = "source node"
        raw = entry["synonyms"][0]
        name = re.sub(r"^(VH_F_|Allen_)", "", raw)
        side = re.search(r"_([LR])$", name)
        if side:
            name = ("Left " if side[1] == "L" else "Right ") + name[:-2]
        entry["name"] = name.replace("_", " ")
        direction = re.search(r"\b(left|right)\b", entry["name"], re.I)
        if direction:
            entry["laterality"] = direction[1].lower()
            entry["group"] = entry["laterality"].capitalize()
    if entry["system"] == "Regional anatomy" and re.fullmatch(
        r"(Right|Left) (femur|tibia|fibula|patella)", entry["name"]
    ):
        entry["secondarySystems"] = ["Skeleton"]
    if entry["name"] == "pineal body":
        entry["secondarySystems"] = ["Endocrine System"]

for path, catalog in catalogs.items():
    catalog["counts"]["verifiedMetadata"] = sum(entry["metadataVerified"] for entry in catalog["structures"])
    path.write_text(json.dumps(catalog, separators=(",", ":")) + "\n")
    print(path, catalog["counts"]["verifiedMetadata"])
