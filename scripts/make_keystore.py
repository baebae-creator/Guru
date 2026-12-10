#!/usr/bin/env python3
"""구루팔로우 안드로이드 업로드 키스토어(.p12) 생성.

비밀번호는 vault 의 GURUFOLLOW_KEYSTORE_PASSWORD 에서 온다(명령줄에 이름을 적어 읽는다).
  GURUFOLLOW_KEYSTORE_PASSWORD="$GURUFOLLOW_KEYSTORE_PASSWORD" python3 scripts/make_keystore.py
만들어지는 파일: .secrets/gurufollow-upload.p12 (gitignore) · alias: gurufollow
"""
from __future__ import annotations

import datetime as dt
import os
import pathlib

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

ALIAS = "gurufollow"
OUT = pathlib.Path(__file__).resolve().parent.parent / ".secrets" / "gurufollow-upload.p12"

password = os.environ.get("GURUFOLLOW_KEYSTORE_PASSWORD", "")
if len(password) < 8:
    raise SystemExit("GURUFOLLOW_KEYSTORE_PASSWORD is missing or too short")

key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
name = x509.Name(
    [
        x509.NameAttribute(NameOID.COUNTRY_NAME, "KR"),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, "BaeBae"),
        x509.NameAttribute(NameOID.COMMON_NAME, "GuruFollow"),
    ]
)
now = dt.datetime.now(dt.timezone.utc)
cert = (
    x509.CertificateBuilder()
    .subject_name(name)
    .issuer_name(name)
    .public_key(key.public_key())
    .serial_number(x509.random_serial_number())
    .not_valid_before(now - dt.timedelta(days=1))
    .not_valid_after(now + dt.timedelta(days=365 * 30))
    .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
    .sign(key, hashes.SHA256())
)

blob = pkcs12.serialize_key_and_certificates(
    ALIAS.encode(),
    key,
    cert,
    None,
    serialization.BestAvailableEncryption(password.encode()),
)
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_bytes(blob)
print("wrote", OUT, "bytes", len(blob), "alias", ALIAS)
