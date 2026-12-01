"""FHIR R4 output (PDF: "FHIR-Compliant JSON", "Structured JSON Output").

One Bundle (type "collection") per prescription:
    Patient              anonymous placeholder; no name, age or other personal detail is ever copied
    MedicationRequest    one per medicine: RxNorm coding when found, the drug-dictionary name, Dosage
    Condition            one per diagnosis, ICD-10-CM coding
    AllergyIntolerance   one per allergy written on the prescription
Before the person reviews it every resource is a draft (status "draft" / verificationStatus "unconfirmed");
after review (``build(..., reviewed=True)``) medicines become "active" and diagnoses / allergies "confirmed".
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from .dosage import fhir_dosage
from .rxnorm import SYSTEM as RXNORM

ICD10CM = "http://hl7.org/fhir/sid/icd-10-cm"
CONDITION_VERIFICATION = "http://terminology.hl7.org/CodeSystem/condition-ver-status"
ALLERGY_VERIFICATION = "http://terminology.hl7.org/CodeSystem/allergyintolerance-verification"


def _urn() -> str:
    return f"urn:uuid:{uuid.uuid4()}"


def _medication_concept(med: Dict[str, Any]) -> Dict[str, Any]:
    rx = med.get("rxnorm") or {}
    coding: List[Dict[str, str]] = []
    if rx.get("clinical_drug"):
        coding.append({"system": RXNORM, "code": rx["clinical_drug"]["rxcui"], "display": rx["clinical_drug"]["name"]})
    else:
        coding += [{"system": RXNORM, "code": i["rxcui"], "display": i["rxnorm_name"]}
                   for i in rx.get("ingredients") or [] if i.get("rxcui")]
    name = med.get("suggested_name") or med.get("name") or ""
    text = name + (f" ({med['composition']})" if med.get("composition") else "")
    return {"coding": coding, "text": text} if coding else {"text": text}


def build(result: Dict[str, Any], reviewed: bool = False) -> Dict[str, Any]:
    patient_ref = _urn()
    entries: List[Dict[str, Any]] = [{"fullUrl": patient_ref, "resource": {
        "resourceType": "Patient", "meta": {"tag": [{"code": "anonymous", "display": "No personal details recorded"}]}}}]
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for med in result.get("medicines") or []:
        if med.get("non_medicine") or med.get("removed"):
            continue
        notes = [c["text"] for c in med.get("dosage_checks") or []]
        if med.get("match_status") != "matched" and not reviewed:
            notes.append("Name not confirmed against the drug dictionary yet.")
        resource = {
            "resourceType": "MedicationRequest",
            "status": "active" if reviewed else "draft",
            "intent": "order",
            "medicationCodeableConcept": _medication_concept(med),
            "subject": {"reference": patient_ref},
            "authoredOn": now,
            "dosageInstruction": [fhir_dosage(med.get("dosage") or {})],
        }
        if notes:
            resource["note"] = [{"text": n} for n in notes]
        entries.append({"fullUrl": _urn(), "resource": resource})
    for dx in result.get("diagnoses") or []:
        if dx.get("removed"):
            continue
        code: Dict[str, Any] = {"text": dx["text"]}
        if dx.get("icd10"):
            code["coding"] = [{"system": ICD10CM, "code": dx["icd10"]["code"], "display": dx["icd10"]["description"]}]
        entries.append({"fullUrl": _urn(), "resource": {
            "resourceType": "Condition", "code": code, "subject": {"reference": patient_ref},
            "verificationStatus": {"coding": [{"system": CONDITION_VERIFICATION,
                                               "code": "confirmed" if reviewed else "unconfirmed"}]}}})
    for a in (result.get("allergies") or {}).get("items") or []:
        if a.get("removed"):
            continue
        entries.append({"fullUrl": _urn(), "resource": {
            "resourceType": "AllergyIntolerance", "patient": {"reference": patient_ref},
            "type": "allergy", "category": ["medication"], "code": {"text": a["substance"]},
            "verificationStatus": {"coding": [{"system": ALLERGY_VERIFICATION,
                                               "code": "confirmed" if reviewed else "unconfirmed"}]}}})
    return {"resourceType": "Bundle", "type": "collection", "timestamp": now,
            "meta": {"tag": [{"code": "reviewed" if reviewed else "draft",
                              "display": "Checked by a person" if reviewed else "Not yet checked by a person"}]},
            "entry": entries}
