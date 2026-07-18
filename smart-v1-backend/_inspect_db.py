import psycopg2
import json

conn = psycopg2.connect(
    "postgresql://neondb_owner:npg_Nbil5Tst1cRD@ep-royal-dawn-at92zeqx-pooler.c-9.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
)
cur = conn.cursor()

# daily_energy_insights schema
cur.execute("""
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema='public' AND table_name='daily_energy_insights'
    ORDER BY ordinal_position
""")
print("=== daily_energy_insights columns ===")
for r in cur.fetchall():
    print(f"  {r[0]:35s} {r[1]:30s} null={r[2]}")

cur.execute("SELECT COUNT(*) FROM daily_energy_insights")
print(f"  ROWS: {cur.fetchone()[0]}")

cur.execute("SELECT * FROM daily_energy_insights LIMIT 2")
cols = [d[0] for d in cur.description]
print("  COLUMNS (from query):", cols)
for row in cur.fetchall():
    print("  ROW:", row)

# sample LCLid values
cur.execute("SELECT DISTINCT lclid FROM daily_energy_insights LIMIT 5")
print("  Sample LCLid:", [r[0] for r in cur.fetchall()])

# date range
cur.execute("SELECT MIN(date), MAX(date) FROM daily_energy_insights")
print("  Date range:", cur.fetchone())

# Check if these specific columns exist
for col in ("shift_name", "shift_id", "max_z_score", "total_actual_kwh", "total_predicted_kwh", "anomalies_detected", "acorn_group", "tariff"):
    cur.execute(
        "SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='daily_energy_insights' AND column_name=%s",
        (col,)
    )
    exists = cur.fetchone() is not None
    print(f"  column '{col}': {'OK' if exists else 'MISSING'}")

# distinct shift_name values
try:
    cur.execute("SELECT DISTINCT shift_name FROM daily_energy_insights")
    print("  Distinct shift_name:", [r[0] for r in cur.fetchall()])
except Exception as e:
    print("  shift_name error:", e)

# sample of distinct LCLids count
try:
    cur.execute("SELECT COUNT(DISTINCT lclid) FROM daily_energy_insights")
    print("  Distinct LCLid count:", cur.fetchone()[0])
except Exception as e:
    print("  count error:", e)

cur.close()
conn.close()
