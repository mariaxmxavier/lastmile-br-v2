"""Destination knowledge module: guidance, reports, extraction drafts and human review.

The extraction package stores drafts through ``store_draft``. Report text is
data, never instructions. Shared output is redacted by ``redaction``.
"""

from app.destination_knowledge.service import KnowledgeError, store_draft

__all__ = ["KnowledgeError", "store_draft"]
