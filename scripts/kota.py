"""Daftar kota dibaca dari kota.json (sumber yang sama untuk semua skrip)."""
import json, pathlib

CITIES = json.loads((pathlib.Path(__file__).parent / 'kota.json').read_text())
