const express = require('express');
const mongoose = require('mongoose');
const Note = require('../models/Note');
const { authenticateToken } = require('../middleware/auth');
const authorizeRoles = require('../middleware/rbac');
const appEvents = require('../events/appEvents');

const router = express.Router();

// All /api/notes routes require a valid JWT
router.use(authenticateToken);

/**
 * Verify that the authenticated user owns the note or has admin privileges.
 */
async function findAuthorizedNote(noteId, user, res) {
  if (!mongoose.isValidObjectId(noteId)) {
    res.status(400).json({ message: 'Invalid note ID' });
    return null;
  }

  const note = await Note.findById(noteId);
  if (!note) {
    res.status(404).json({ message: 'Note not found' });
    return null;
  }

  const isOwner = note.owner.toString() === user.id;
  if (!isOwner && user.role !== 'admin') {
    res.status(403).json({ message: 'Access denied: you do not own this note' });
    return null;
  }

  return note;
}

/**
 * GET /api/notes/all
 * Admin-only RBAC endpoint to view notes across all users.
 */
router.get('/all', authorizeRoles('admin'), async (req, res) => {
  try {
    const notes = await Note.find()
      .populate('owner', 'username email role')
      .sort({ createdAt: -1 });
    return res.status(200).json(notes);
  } catch (err) {
    console.error('[notes/all] Error:', err.message);
    return res.status(500).json({ message: 'Server error' });
  }
});

/**
 * POST /api/notes
 * Create a new personal note owned by the authenticated user.
 */
router.post('/', async (req, res) => {
  try {
    const { title, content } = req.body;
    if (!title || !content) {
      return res.status(400).json({ message: 'Title and content are required' });
    }

    const note = await Note.create({
      title: String(title).trim(),
      content: String(content).trim(),
      owner: req.user.id,
    });

    appEvents.emit('note:created', {
      noteId: note._id.toString(),
      title: note.title,
      owner: req.user.id,
    });

    return res.status(201).json(note);
  } catch (err) {
    console.error('[notes/create] Error:', err.message);
    return res.status(500).json({ message: 'Server error creating note' });
  }
});

/**
 * GET /api/notes
 * Retrieve all notes belonging to the authenticated user.
 */
router.get('/', async (req, res) => {
  try {
    const notes = await Note.find({ owner: req.user.id }).sort({ createdAt: 1 });
    return res.status(200).json(notes);
  } catch (err) {
    console.error('[notes/list] Error:', err.message);
    return res.status(500).json({ message: 'Server error retrieving notes' });
  }
});

/**
 * GET /api/notes/:id
 * Retrieve a single note by ID (owner or admin only).
 */
router.get('/:id', async (req, res) => {
  try {
    const note = await findAuthorizedNote(req.params.id, req.user, res);
    if (!note) return;
    return res.status(200).json(note);
  } catch (err) {
    console.error('[notes/get] Error:', err.message);
    return res.status(500).json({ message: 'Server error' });
  }
});

/**
 * PUT /api/notes/:id
 * Update a note by ID (owner or admin only).
 */
router.put('/:id', async (req, res) => {
  try {
    const note = await findAuthorizedNote(req.params.id, req.user, res);
    if (!note) return;

    const { title, content } = req.body;
    if (!title && !content) {
      return res.status(400).json({ message: 'Provide title or content to update' });
    }

    if (title !== undefined) note.title = String(title).trim();
    if (content !== undefined) note.content = String(content).trim();
    await note.save();

    appEvents.emit('note:updated', {
      noteId: note._id.toString(),
      userId: req.user.id,
    });

    return res.status(200).json(note);
  } catch (err) {
    console.error('[notes/update] Error:', err.message);
    return res.status(500).json({ message: 'Server error updating note' });
  }
});

/**
 * DELETE /api/notes/:id
 * Delete a note by ID (owner or admin only).
 */
router.delete('/:id', async (req, res) => {
  try {
    const note = await findAuthorizedNote(req.params.id, req.user, res);
    if (!note) return;

    await note.deleteOne();

    appEvents.emit('note:deleted', {
      noteId: note._id.toString(),
      userId: req.user.id,
    });

    return res.status(200).json({ message: 'Note deleted', id: note._id });
  } catch (err) {
    console.error('[notes/delete] Error:', err.message);
    return res.status(500).json({ message: 'Server error deleting note' });
  }
});

module.exports = router;
