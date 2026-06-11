from enum import Enum


class NiuralRecordPrefix(str, Enum):
    ORG = "org"
    NIURAL = "niural"
    EMAIL_TEMPLATE = "email_template"


ORG_PK = f"{NiuralRecordPrefix.ORG.value}#{NiuralRecordPrefix.NIURAL.value}"
EMAIL_TEMPLATE_SK_PREFIX = NiuralRecordPrefix.EMAIL_TEMPLATE.value
