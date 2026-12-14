"""Adversarial privacy checks (story 14): crafted inputs must not leak through shared routes."""

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient

from app.destination_knowledge.redaction import redact_text

SECRETS = [
    ("CPF 123.456.789-09", "123.456.789-09"),
    ("cpf 12345678909", "12345678909"),
    ("meu cpf é 123 456 789 09", "789 09"),
    ("tel (11) 91234-5678", "91234-5678"),
    ("whatsapp 11 9 1234 5678", "1234 5678"),
    ("email joao.silva@gmail.com", "joao.silva"),
    ("placa ABC1D23", "ABC1D23"),
    ("placa abc1d23", "abc1d23"),
    ("placa ABC-1234", "ABC-1234"),
    ("código do portão 1234", "1234"),
    ("senha: abc123", "abc123"),
    ("SENHA DO PORTÃO 99", "PORTÃO 99"),
    ("Código de acesso do condomínio: 7788", "7788"),
    ("código 1 2 3 4", "2 3 4"),
    ("digite 1234# no portão", "1234"),
    ("Meu nome é Maria Souza", "Maria"),
    ("me chamo Carlos", "Carlos"),
]


@pytest.mark.parametrize(("text", "secret"), SECRETS)
def test_redact_text_hides_secret(text: str, secret: str) -> None:
    """Each crafted input loses its secret after redaction."""
    assert secret not in redact_text(text)


@pytest.mark.parametrize(("text", "secret"), SECRETS)
def test_secret_never_reaches_shared_routes(
    client: TestClient, text: str, secret: str
) -> None:
    """A secret in a confirmed report is absent from guidance, detail, queue and draft."""
    client.post("/api/scenario", json={"scenario_id": "S05"})
    body = {
        "destination_id": "DST001",
        "courier_id": "COU001",
        "kind": "entrance",
        "text": f"Entrada pela lateral. {text}",
        "confirm": True,
    }
    created = client.post("/api/reports", json=body)
    assert created.status_code == 201, created.text
    report_id = created.json()["report_id"]
    shared = [
        client.get("/api/destinations/DST001/guidance"),
        client.get(f"/api/reports/{report_id}"),
        client.get("/api/reports/pending"),
    ]
    draft = client.post(
        f"/api/reports/{report_id}/extractions", json={"preferred_mode": "manual"}
    )
    shared.append(draft)
    for response in shared:
        assert response.status_code in (200, 201), (response.url, response.text)
        assert secret not in json.dumps(response.json(), ensure_ascii=False)
