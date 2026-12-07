const path = require('path');
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Serve the web app static files when running locally or via public/
app.use(express.static(path.join(__dirname, '..', 'public')));

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY;

const supabase =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

function requireSupabase(res) {
  if (!supabase) {
    res.status(500).json({
      error: 'Supabase credentials are not configured (set SUPABASE_URL and SUPABASE_KEY).',
    });
    return false;
  }
  return true;
}

function startOfTodayIso() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.toISOString();
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'lazuli-backend',
    supabaseConfigured: Boolean(supabase),
    timestamp: new Date().toISOString(),
  });
});

// Get profile + today's hydration records
app.get('/api/state', async (req, res) => {
  if (!requireSupabase(res)) return;

  const deviceId = String(req.query.deviceId || 'default-lazuli');

  try {
    let { data: profile, error: profileError } = await supabase
      .from('lazuli_profiles')
      .select('*')
      .eq('device_id', deviceId)
      .maybeSingle();

    if (profileError) throw profileError;

    if (!profile) {
      const { data: created, error: createError } = await supabase
        .from('lazuli_profiles')
        .insert({ device_id: deviceId })
        .select('*')
        .single();
      if (createError) throw createError;
      profile = created;
    }

    const { data: records, error: recordsError } = await supabase
      .from('lazuli_drink_records')
      .select('*')
      .eq('device_id', deviceId)
      .gte('created_at', startOfTodayIso())
      .order('created_at', { ascending: false });

    if (recordsError) throw recordsError;

    const currentIntake = (records || []).reduce((sum, r) => sum + (r.amount_ml || 0), 0);

    res.json({
      profile,
      currentIntake,
      records: records || [],
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load state' });
  }
});

// Update tumbler profile / goal / settings
app.put('/api/profile', async (req, res) => {
  if (!requireSupabase(res)) return;

  const {
    deviceId = 'default-lazuli',
    bottleName,
    bottleCapacity,
    bottleRemaining,
    dailyGoalMl,
    glasses,
    heightCm,
    weightKg,
    activityLevel,
    healthCondition,
    hydrationReminders,
  } = req.body || {};

  const updates = {
    device_id: deviceId,
    updated_at: new Date().toISOString(),
  };

  if (bottleName !== undefined) updates.bottle_name = String(bottleName);
  if (bottleCapacity !== undefined) updates.bottle_capacity = Number(bottleCapacity);
  if (bottleRemaining !== undefined) updates.bottle_remaining = Number(bottleRemaining);
  if (dailyGoalMl !== undefined) updates.daily_goal_ml = Number(dailyGoalMl);
  if (glasses !== undefined) updates.glasses = Number(glasses);
  if (heightCm !== undefined) updates.height_cm = String(heightCm);
  if (weightKg !== undefined) updates.weight_kg = String(weightKg);
  if (activityLevel !== undefined) updates.activity_level = String(activityLevel);
  if (healthCondition !== undefined) updates.health_condition = String(healthCondition);
  if (hydrationReminders !== undefined) updates.hydration_reminders = Boolean(hydrationReminders);

  try {
    const { data, error } = await supabase
      .from('lazuli_profiles')
      .upsert(updates, { onConflict: 'device_id' })
      .select('*')
      .single();

    if (error) throw error;
    res.json({ profile: data });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update profile' });
  }
});

// Log a sip
app.post('/api/sips', async (req, res) => {
  if (!requireSupabase(res)) return;

  const {
    deviceId = 'default-lazuli',
    amountMl = 150,
    tempC = 24,
    tempLabel = 'Just Right',
    bottleRemaining,
  } = req.body || {};

  try {
    const { data: record, error: insertError } = await supabase
      .from('lazuli_drink_records')
      .insert({
        device_id: deviceId,
        amount_ml: Number(amountMl),
        temp_c: Number(tempC),
        temp_label: String(tempLabel),
      })
      .select('*')
      .single();

    if (insertError) throw insertError;

    if (bottleRemaining !== undefined) {
      await supabase
        .from('lazuli_profiles')
        .upsert(
          {
            device_id: deviceId,
            bottle_remaining: Number(bottleRemaining),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'device_id' },
        );
    }

    res.status(201).json({ record });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to log sip' });
  }
});

// Reset today's hydration records
app.delete('/api/sips', async (req, res) => {
  if (!requireSupabase(res)) return;

  const deviceId = String(req.query.deviceId || 'default-lazuli');

  try {
    const { error } = await supabase
      .from('lazuli_drink_records')
      .delete()
      .eq('device_id', deviceId)
      .gte('created_at', startOfTodayIso());

    if (error) throw error;

    await supabase
      .from('lazuli_profiles')
      .upsert(
        {
          device_id: deviceId,
          bottle_remaining: 750,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'device_id' },
      );

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to reset records' });
  }
});

module.exports = app;
