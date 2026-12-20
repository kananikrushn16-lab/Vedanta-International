import express from 'express';
import { getDb } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import {
  approveAndPublishNow,
  approveAndSchedule,
  cancelScheduleQueueItem,
  createOrUpdateQueueEntry,
  deleteDraftItem,
  editQueueItem,
  getQueueCounts,
  getQueueItemById,
  listQueueItems,
  publishDraftNow,
  rejectQueueItem,
  renderQueuePreviewHtml,
  rescheduleQueueItem,
  runDueScheduledPublishing,
  scheduleDraftAndPublish,
  submitDraftToApproval,
} from '../utils/publishingManager.js';

const router = express.Router();
router.use(requireAuth);

router.get('/counts', (_req, res) => {
  const db = getDb();
  res.json(getQueueCounts(db));
});

router.get('/', (req, res) => {
  const db = getDb();
  const category = String(req.query.category || 'approval').trim().toLowerCase() === 'draft' ? 'draft' : 'approval';
  const statusFilter = String(req.query.status || 'active').trim().toLowerCase();
  const q = String(req.query.q || '');
  const page = String(req.query.page || 'all');

  const items = listQueueItems(db, { category, statusFilter, q, page });
  res.json({
    category,
    statusFilter,
    items,
    counts: getQueueCounts(db),
  });
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const item = getQueueItemById(db, req.params.id);
  if (!item) return res.status(404).json({ error: 'Update record not found.' });
  res.json({ item });
});

router.get('/:id/preview', (req, res) => {
  try {
    const db = getDb();
    const compareMode = req.query.compare === 'baseline' ? 'baseline' : 'proposed';
    const html = renderQueuePreviewHtml(db, req.params.id, { compareMode });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    res.status(404).send(`<h1>Preview Error</h1><p>${err.message}</p>`);
  }
});

router.post('/save-draft', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const b = req.body || {};
    const item = createOrUpdateQueueEntry(db, {
      updateId: b.updateId || '',
      title: b.title,
      targetType: b.targetType,
      targetId: b.targetId,
      pageSlug: b.pageSlug || '',
      pageName: b.pageName,
      sectionId: b.sectionId || '',
      sectionName: b.sectionName,
      previewSlug: b.previewSlug || '',
      payload: b.payload,
      intent: 'draft',
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to save draft.' });
  }
});

router.post('/submit', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const b = req.body || {};
    const item = createOrUpdateQueueEntry(db, {
      updateId: b.updateId || '',
      title: b.title,
      targetType: b.targetType,
      targetId: b.targetId,
      pageSlug: b.pageSlug || '',
      pageName: b.pageName,
      sectionId: b.sectionId || '',
      sectionName: b.sectionName,
      previewSlug: b.previewSlug || '',
      payload: b.payload,
      intent: 'submit',
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to submit update for approval.' });
  }
});

router.put('/:id', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const b = req.body || {};
    const item = editQueueItem(db, {
      id: req.params.id,
      title: b.title,
      pageName: b.pageName,
      sectionName: b.sectionName,
      payload: b.payload,
      saveAsDraft: Boolean(b.saveAsDraft),
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to edit update.' });
  }
});

// Draft actions
router.post('/:id/draft/publish-now', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const item = publishDraftNow(db, {
      id: req.params.id,
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to publish draft.', counts: getQueueCounts(getDb()) });
  }
});

router.post('/:id/draft/schedule', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const b = req.body || {};
    const item = scheduleDraftAndPublish(db, {
      id: req.params.id,
      date: b.date,
      time: b.time,
      scheduledAtIso: b.scheduledAtIso,
      timezone: b.timezone || 'Asia/Kolkata',
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to schedule draft.' });
  }
});

router.post('/:id/draft/submit', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const item = submitDraftToApproval(db, {
      id: req.params.id,
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to submit draft for approval.' });
  }
});

// Approval actions
router.post('/:id/approve-publish', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const item = approveAndPublishNow(db, {
      id: req.params.id,
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to approve & publish.', counts: getQueueCounts(getDb()) });
  }
});

router.post('/:id/approve-schedule', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const b = req.body || {};
    const item = approveAndSchedule(db, {
      id: req.params.id,
      date: b.date,
      time: b.time,
      scheduledAtIso: b.scheduledAtIso,
      timezone: b.timezone || 'Asia/Kolkata',
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to schedule approved update.' });
  }
});

router.post('/:id/reschedule', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const b = req.body || {};
    const item = rescheduleQueueItem(db, {
      id: req.params.id,
      date: b.date,
      time: b.time,
      scheduledAtIso: b.scheduledAtIso,
      timezone: b.timezone || 'Asia/Kolkata',
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to reschedule update.' });
  }
});

router.post('/:id/cancel-schedule', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const item = cancelScheduleQueueItem(db, {
      id: req.params.id,
      returnTo: req.body?.returnTo,
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to cancel scheduled release.' });
  }
});

router.post('/:id/reject', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const item = rejectQueueItem(db, {
      id: req.params.id,
      reason: req.body?.reason || '',
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, item, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to reject update.' });
  }
});

router.delete('/:id', requireCsrf, (req, res) => {
  try {
    const db = getDb();
    const result = deleteDraftItem(db, {
      id: req.params.id,
      adminUser: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, ...result, counts: getQueueCounts(db) });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to delete draft.' });
  }
});

router.post('/scheduler/run', requireCsrf, (_req, res) => {
  const db = getDb();
  const executed = runDueScheduledPublishing(db);
  res.json({ success: true, executed, counts: getQueueCounts(db) });
});

export default router;
