"""Populate an existing browser workspace using a securely entered session token."""

import getpass
import time

import httpx


def main():
    token = getpass.getpass("Local session token (hidden): ")
    with httpx.Client(
        base_url="http://127.0.0.1:8000/api/",
        headers={"Authorization": "Bearer " + token},
        timeout=60,
        trust_env=False,
    ) as client:
        bases = client.get("bases").raise_for_status().json()
        base = next((b for b in bases if b["name"] == "Northstar Works"), None)
        if not base:
            base = client.post("bases", json={"name": "Northstar Works"}).raise_for_status().json()
        path = "bases/" + base["id"]
        job = client.post(path + "/samples").raise_for_status().json()
        while True:
            data = client.get(path + "/jobs/" + job["id"]).raise_for_status().json()
            print(data["stage"], data["percent"])
            if data["state"] == "done":
                print(data["result"])
                return
            if data["state"] == "error":
                raise SystemExit(data["stage"])
            time.sleep(1)


if __name__ == "__main__":
    main()
