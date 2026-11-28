import pytest

from app.config import settings


@pytest.mark.asyncio
async def test_auth_campaign_rbac_and_character_flow(client):
    # 1. Reject invalid invite code
    bad_reg = await client.post(
        "/api/auth/register",
        json={
            "username": "invasor",
            "email": "inv@test.com",
            "password": "password123",
            "invite_code": "WRONG",
        },
    )
    assert bad_reg.status_code == 403

    # 2. Register DM and create campaign
    dm_reg = await client.post(
        "/api/auth/register",
        json={
            "username": "mestre",
            "email": "dm@test.com",
            "password": "password123",
            "invite_code": settings.server_invite_code,
        },
    )
    assert dm_reg.status_code == 201
    assert dm_reg.json()["is_admin"] is True

    camp_res = await client.post(
        "/api/campaigns",
        json={"name": "Curse of Vecna", "description": "Campanha 5.5e"},
    )
    assert camp_res.status_code == 201
    campaign = camp_res.json()
    invite_code = campaign["invite_code"]
    campaign_id = campaign["id"]

    # Logout DM
    await client.post("/api/auth/logout")

    # 3. Register Player, join campaign, create character
    pl_reg = await client.post(
        "/api/auth/register",
        json={
            "username": "jogador1",
            "email": "p1@test.com",
            "password": "password123",
            "invite_code": settings.server_invite_code,
        },
    )
    assert pl_reg.status_code == 201

    join_res = await client.post("/api/campaigns/join", json={"invite_code": invite_code})
    assert join_res.status_code == 200

    char_res = await client.post(
        "/api/characters",
        json={
            "name": "Kaelen",
            "campaign_id": campaign_id,
            "sheet_data": {
                "classes": [{"class_slug": "fighter-xphb", "class_name": "Fighter", "level": 1, "hit_die": 10}],
                "base_abilities": {"str": 16, "dex": 14, "con": 14, "int": 10, "wis": 12, "cha": 8},
                "save_proficiencies": ["str", "con"],
            },
        },
    )
    assert char_res.status_code == 201
    char_id = char_res.json()["id"]
    assert char_res.json()["computed"]["hp_max"] == 12

    # Roll dice in campaign
    roll_res = await client.post(
        f"/api/campaigns/{campaign_id}/roll",
        json={"label": "Iniciativa", "expression": "1d20+2", "character_id": char_id, "character_name": "Kaelen"},
    )
    assert roll_res.status_code == 200
    assert 3 <= roll_res.json()["total"] <= 22

    # Level up character
    lvl_res = await client.post(
        f"/api/characters/{char_id}/level-up",
        json={"class_slug": "fighter-xphb", "class_name": "Fighter", "hit_die": 10},
    )
    assert lvl_res.status_code == 200
    assert lvl_res.json()["level_total"] == 2
    assert lvl_res.json()["computed"]["hp_max"] == 20

    # Export JSON
    exp_res = await client.get(f"/api/characters/{char_id}/export")
    assert exp_res.status_code == 200
    assert exp_res.json()["name"] == "Kaelen"

    # 4. DM logs back in and can edit player's sheet in their campaign
    await client.post("/api/auth/logout")
    await client.post("/api/auth/login", json={"identifier": "mestre", "password": "password123"})

    dm_get = await client.get(f"/api/characters/{char_id}")
    assert dm_get.status_code == 200
    assert dm_get.json()["can_edit"] is True
    sheet_data = dm_get.json()["sheet_data"]
    sheet_data["hp_current"] = 15

    dm_put = await client.put(
        f"/api/characters/{char_id}",
        json={"version": dm_get.json()["version"], "sheet_data": sheet_data},
    )
    assert dm_put.status_code == 200
    assert dm_put.json()["sheet_data"]["hp_current"] == 15
