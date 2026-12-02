import json
import os
import sys
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

base = os.getenv("COCINA_API_BASE", "http://127.0.0.1:3000/api").rstrip("/")
query = urlencode(dict(desde="2026-11-29", hasta="2026-11-29", proveedorId=2, estado="RECIBIDA_PARCIAL"))
request = Request(base + "/reportes/compras?" + query, headers={"Authorization": "Bearer " + os.environ["COCINA_API_TOKEN"]})
try:
    with urlopen(request, timeout=10) as respuesta:
        print(json.dumps(json.load(respuesta), indent=2, ensure_ascii=False))
except HTTPError as error:
    sys.exit(f"HTTP {error.code} {error.read().decode('utf-8')}")
