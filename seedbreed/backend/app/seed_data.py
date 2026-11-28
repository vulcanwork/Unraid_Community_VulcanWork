"""Seed the database with one example grow so a fresh install isn't empty.

Runs on every container start, but only adds the examples once: the first
time it runs on an empty database. After that it records the fact in the
`app_meta` table and does nothing, so examples you delete stay deleted
across restarts and updates. A database that already holds your own records
(an install from before this check existed) is marked done without seeding.

To bring the examples back on purpose, run with --force inside the container:
    docker exec -it seedbreed python -m app.seed_data --force
"""
import sys
from datetime import date
from .database import SessionLocal, Base, engine, run_lightweight_migrations
from . import models

Base.metadata.create_all(bind=engine)
run_lightweight_migrations()

EXAMPLES_SEEDED_KEY = "examples_seeded"


def get_or_create(db, model, defaults=None, **lookup):
    obj = db.query(model).filter_by(**lookup).first()
    if obj:
        return obj, False
    params = {**lookup, **(defaults or {})}
    obj = model(**params)
    db.add(obj)
    db.flush()
    return obj, True


def _has_user_data(db) -> bool:
    return any(
        db.query(m).first() is not None
        for m in (models.Strain, models.Seed, models.Grow, models.Plant)
    )


def _mark_seeded(db) -> None:
    if not db.get(models.AppMeta, EXAMPLES_SEEDED_KEY):
        db.add(models.AppMeta(key=EXAMPLES_SEEDED_KEY, value=date.today().isoformat()))


def seed_examples(db, force: bool = False) -> bool:
    """Add the example grow if this DB has never had it. Returns True if it seeded."""
    if not force:
        if db.get(models.AppMeta, EXAMPLES_SEEDED_KEY):
            return False
        if _has_user_data(db):
            _mark_seeded(db)
            db.commit()
            return False

    # ---- Strains ----
    sa, _ = get_or_create(db, models.Strain, name="Example Strain A",
                          defaults={"type": "hybrid"})
    sb, _ = get_or_create(db, models.Strain, name="Example Strain B",
                          defaults={"type": "hybrid"})

    # ---- Seeds (one batch per strain; both seeds went into the example plants) ----
    sa_seed, _ = get_or_create(
        db, models.Seed, strain_id=sa.id,
        defaults={"origin": models.SeedOrigin.purchased, "quantity": 2,
                  "seeds_remaining": 0, "notes": "Example seed batch"},
    )
    sb_seed, _ = get_or_create(
        db, models.Seed, strain_id=sb.id,
        defaults={"origin": models.SeedOrigin.purchased, "quantity": 2,
                  "seeds_remaining": 0, "notes": "Example seed batch"},
    )

    # ---- Grow ----
    grow, created = get_or_create(
        db, models.Grow, name="Example Grow",
        defaults={
            "start_date": date(2026, 1, 1),
            "location": "Example location",
            "notes": "Comparing natural vs. chemical fertilization across two "
                     "groups, same strains in both, as a demo of the comparison "
                     "feature. Edit or delete this grow once you're ready to "
                     "log your own.",
        },
    )

    if created:
        g1 = models.Group(
            grow_id=grow.id, name="Group 1 (Natural)",
            fertilizer_type=models.FertilizerType.natural,
            description="Example natural-fertilizer group",
            identifier="Group 1",
        )
        g2 = models.Group(
            grow_id=grow.id, name="Group 2 (Chemical)",
            fertilizer_type=models.FertilizerType.chemical,
            description="Example chemical-fertilizer group",
            identifier="Group 2",
        )
        db.add_all([g1, g2])
        db.flush()
    else:
        g1 = db.query(models.Group).filter_by(grow_id=grow.id,
                                              name="Group 1 (Natural)").first()
        g2 = db.query(models.Group).filter_by(grow_id=grow.id,
                                              name="Group 2 (Chemical)").first()

    # ---- Plants ----
    plant_specs = [
        ("Strain A (G1 left)",  sa_seed.id, g1.id if g1 else None, "left"),
        ("Strain B (G1 right)", sb_seed.id, g1.id if g1 else None, "right"),
        ("Strain A (G2 left)",  sa_seed.id, g2.id if g2 else None, "left"),
        ("Strain B (G2 right)", sb_seed.id, g2.id if g2 else None, "right"),
    ]
    for label, seed_id, group_id, pos in plant_specs:
        get_or_create(
            db, models.Plant, label=label,
            defaults={
                "seed_id": seed_id, "grow_id": grow.id, "group_id": group_id,
                "position": pos,
                "germination_date": date(2026, 1, 1),
                "transplant_date": date(2026, 2, 15),
            },
        )

    _mark_seeded(db)
    db.commit()
    return True


def main(argv=None):
    force = "--force" in (argv if argv is not None else sys.argv[1:])
    db = SessionLocal()
    try:
        if seed_examples(db, force=force):
            print("Example data added.")
        else:
            print("Example data already set up once; skipping (use --force to re-add).")
    finally:
        db.close()


if __name__ == "__main__":
    main()
