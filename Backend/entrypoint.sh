#!/bin/sh
set -e

echo "=== [GreenLife AI Backend Entrypoint] ==="
echo "Running database migrations (schema updates only - data is preserved)..."
python manage.py migrate --fake-initial --noinput

# SAFEGUARD: Never run seed scripts on live client databases unless explicitly requested
if [ "$SEED_DATABASE" = "true" ]; then
    echo "SEED_DATABASE=true detected: Running initial database seeds..."
    python seed_all.py
else
    echo "Production Mode: Database seeding skipped. Live client records are 100% preserved."
fi

echo "Starting WSGI server (Gunicorn)..."
exec "$@"
