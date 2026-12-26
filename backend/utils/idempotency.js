/**
 * Pulse Fitness Hub - Server-Side Idempotency Helper
 * Prevents duplicate writes when offline sync operations are retried.
 * Compatible with MySQL 8.0 and TiDB Cloud transactions.
 */

const { pool } = require('../config/database');

// Accepts UUIDs and safe client-generated operation IDs (8-64 chars)
const OPERATION_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

/**
 * Extract optional operation ID from X-Operation-Id header or request body.
 * Returns { ok: true, operationId: string|null } or { ok: false, error: string }.
 */
function extractOperationId(req) {
  const headerVal = req.headers && req.headers['x-operation-id'];
  const bodyVal = req.body && req.body.operationId;
  const raw = headerVal !== undefined ? headerVal : bodyVal;

  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, operationId: null };
  }

  const trimmed = String(raw).trim();
  if (!OPERATION_ID_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: 'Invalid operation ID format.'
    };
  }

  return { ok: true, operationId: trimmed };
}

/**
 * Parse stored JSON payload safely.
 */
function safeParsePayload(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Reply from a previously completed sync_operations row after verifying ownership.
 */
function sendReplayOrConflict(res, row, userId, operationType) {
  if (String(row.user_id) !== String(userId)) {
    return res.status(409).json({
      success: false,
      error: 'Operation ID conflict.'
    });
  }

  if (row.operation_type !== operationType) {
    return res.status(409).json({
      success: false,
      error: 'Operation ID was already used for a different operation type.'
    });
  }

  res.setHeader('X-Idempotent-Replay', 'true');
  const parsed = safeParsePayload(row.response_payload);
  return res.status(Number(row.response_status) || 200).json(
    parsed || { success: true, replayed: true }
  );
}

/**
 * Execute a mutating controller action with optional atomic idempotency.
 *
 * When no operationId is provided, runs workFn(null) directly for full backwards
 * compatibility with existing clients.
 *
 * When an operationId IS provided:
 *   1. Starts a transaction on a dedicated connection.
 *   2. Checks sync_operations FOR UPDATE for an existing completed operation.
 *   3. Verifies ownership (user_id) and operationType; replays original response
 *      if already completed.
 *   4. Otherwise executes workFn(connection) and inserts the sync_operations row
 *      inside the SAME transaction, committing both atomically.
 *
 * workFn(connection) must return:
 *   { status: number, body: object, entityId?: string|number|null, skipRecord?: boolean }
 */
async function runIdempotent(req, res, operationType, workFn) {
  const { ok, operationId, error } = extractOperationId(req);
  if (!ok) {
    return res.status(400).json({ success: false, error });
  }

  const userId = req.session.userId;

  // Backwards-compatible non-idempotent path (no X-Operation-Id / operationId supplied)
  if (!operationId) {
    const result = await workFn(null);
    return res.status(result.status).json(result.body);
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Check whether this operation was already processed
    const [existingRows] = await connection.execute(
      `SELECT user_id, operation_type, status, response_status, response_payload
         FROM sync_operations
        WHERE operation_id = ?
        LIMIT 1
        FOR UPDATE`,
      [operationId]
    );

    if (existingRows.length > 0) {
      await connection.rollback();
      return sendReplayOrConflict(res, existingRows[0], userId, operationType);
    }

    const result = await workFn(connection);

    // Do not record failed validation / 404 outcomes as completed operations
    if (result.skipRecord || result.status >= 400) {
      await connection.rollback();
      return res.status(result.status).json(result.body);
    }

    const entityId = result.entityId !== undefined && result.entityId !== null
      ? String(result.entityId).slice(0, 64)
      : null;

    await connection.execute(
      `INSERT INTO sync_operations (
         operation_id, user_id, operation_type, entity_id, status, response_status, response_payload
       ) VALUES (?, ?, ?, ?, 'completed', ?, ?)`,
      [
        operationId,
        userId,
        operationType,
        entityId,
        result.status,
        JSON.stringify(result.body)
      ]
    );

    await connection.commit();
    return res.status(result.status).json(result.body);
  } catch (err) {
    try {
      await connection.rollback();
    } catch {
      // Ignore rollback errors after disconnect
    }

    // Handle concurrent retry race where the same operation_id committed simultaneously
    if (err && err.code === 'ER_DUP_ENTRY') {
      const [replayRows] = await pool.execute(
        `SELECT user_id, operation_type, status, response_status, response_payload
           FROM sync_operations
          WHERE operation_id = ?
          LIMIT 1`,
        [operationId]
      );
      if (replayRows.length > 0) {
        return sendReplayOrConflict(res, replayRows[0], userId, operationType);
      }
    }

    // Provide a clear, actionable message if the migration has not been applied yet
    if (err && err.code === 'ER_NO_SUCH_TABLE' && String(err.message || '').includes('sync_operations')) {
      return res.status(503).json({
        success: false,
        code: 'SYNC_MIGRATION_REQUIRED',
        error: 'Offline sync table (sync_operations) is not yet installed in the database.'
      });
    }

    throw err;
  } finally {
    connection.release();
  }
}

module.exports = {
  extractOperationId,
  runIdempotent
};
