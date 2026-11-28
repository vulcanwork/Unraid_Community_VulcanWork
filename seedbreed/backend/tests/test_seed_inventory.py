"""Adding a plant draws a seed from a batch, and the example seeder runs once."""
import os

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import models, seed_data
from app.database import Base, run_lightweight_migrations
from tests.conftest import make_plant


def _strain(client, name):
    r = client.post("/api/strains", json={"name": name})
    assert r.status_code == 200, r.text
    return r.json()


def _batch(client, strain_id, quantity, **extra):
    r = client.post("/api/seeds", json={"strain_id": strain_id, "quantity": quantity, **extra})
    assert r.status_code == 200, r.text
    return r.json()


def _remaining(client, seed_id):
    return {s["id"]: s for s in client.get("/api/seeds").json()}[seed_id]["seeds_remaining"]


def test_plant_from_explicit_batch_uses_one_seed(client):
    s = _strain(client, "Draw Explicit")
    b = _batch(client, s["id"], 3)
    p = make_plant(client, "Explicit P", seed_id=b["id"])
    assert p["seed_id"] == b["id"]
    assert _remaining(client, b["id"]) == 2


def test_plant_from_strain_uses_oldest_batch_with_seeds(client):
    s = _strain(client, "Draw By Strain")
    empty = _batch(client, s["id"], 2, seeds_remaining=0, acquired_date="2025-01-01")
    newer = _batch(client, s["id"], 5, acquired_date="2026-06-01")
    older = _batch(client, s["id"], 5, acquired_date="2026-01-01")

    p = make_plant(client, "Strain P", strain_id=s["id"])
    assert p["seed_id"] == older["id"]
    assert _remaining(client, older["id"]) == 4
    assert _remaining(client, newer["id"]) == 5
    assert _remaining(client, empty["id"]) == 0


def test_plant_with_no_seeds_left_is_still_added(client):
    s = _strain(client, "Draw Empty")
    b = _batch(client, s["id"], 1)
    make_plant(client, "Uses Last", strain_id=s["id"])
    assert _remaining(client, b["id"]) == 0

    p = make_plant(client, "Clone", strain_id=s["id"])
    assert p["seed_id"] is None
    assert _remaining(client, b["id"]) == 0


def test_unknown_seed_id_is_rejected(client):
    r = client.post("/api/plants", json={"label": "Bad seed", "seed_id": 999999})
    assert r.status_code == 400


@pytest.fixture
def fresh_db(tmp_path):
    eng = create_engine(f"sqlite:///{os.path.join(tmp_path, 'fresh.db')}")
    Base.metadata.create_all(bind=eng)
    run_lightweight_migrations(eng)
    db = sessionmaker(bind=eng)()
    yield db
    db.close()


def test_examples_are_seeded_once_and_stay_deleted(fresh_db):
    db = fresh_db
    assert seed_data.seed_examples(db) is True
    assert db.query(models.Strain).count() == 2
    assert db.query(models.Plant).count() == 4

    # User deletes everything the example added.
    for m in (models.Plant, models.Group, models.Grow, models.Seed, models.Strain):
        db.query(m).delete()
    db.commit()

    # A restart (or update) must not bring them back.
    assert seed_data.seed_examples(db) is False
    assert db.query(models.Strain).count() == 0
    assert db.query(models.Grow).count() == 0


def test_existing_install_is_not_reseeded(fresh_db):
    """A DB from before the marker existed, with the user's own data."""
    db = fresh_db
    db.add(models.Strain(name="My Own Strain"))
    db.commit()

    assert seed_data.seed_examples(db) is False
    assert db.query(models.Strain).count() == 1
    assert db.get(models.AppMeta, seed_data.EXAMPLES_SEEDED_KEY) is not None


def test_force_reseeds(fresh_db):
    db = fresh_db
    seed_data.seed_examples(db)
    db.query(models.Plant).delete()
    db.commit()
    assert seed_data.seed_examples(db, force=True) is True
    assert db.query(models.Plant).count() == 4
