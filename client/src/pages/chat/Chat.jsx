import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import useGroupSocket from '../../hooks/useGroupSocket.js';
import {
  getGroup,
  getFiles,
  getGroupMessages,
  sendGroupMessage,
  getDirectMessages,
  sendDirectMessage,
  deleteMessage,
  getUnread,
  markRead,
} from '../../api/chat.js';

function errorText(err, fallback) {
  return err?.response?.data?.message || fallback;
}

// A task id like TB-12 becomes a link to the board
function renderText(text, groupId) {
  return text.split(/(TB-\d+)/g).map((part, index) =>
    /^TB-\d+$/.test(part) ? (
      <Link key={index} to={`/groups/${groupId}/board`} className="font-medium text-blue-600 underline">
        {part}
      </Link>
    ) : (
      <span key={index}>{part}</span>
    )
  );
}

export default function Chat() {
  const { id } = useParams();
  const { user } = useAuth();
  const myId = user ? String(user._id || user.id) : '';

  const [isGroupMember, setIsGroupMember] = useState(false);
  const [people, setPeople] = useState([]);
  const [files, setFiles] = useState([]);
  const [selected, setSelected] = useState('group');
  const [messages, setMessages] = useState([]);
  const [unread, setUnread] = useState(0);
  const [text, setText] = useState('');
  const [fileId, setFileId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  async function loadMessages(target = selected) {
    setError('');
    try {
      const res = target === 'group' ? await getGroupMessages(id) : await getDirectMessages(id, target);
      setMessages(res.data);
    } catch (err) {
      setError(errorText(err, 'Could not load messages'));
    }
  }

  async function loadUnread() {
    try {
      const res = await getUnread();
      const mine = res.data.find((item) => String(item.group) === String(id));
      setUnread(mine ? mine.unread : 0);
    } catch {
      setUnread(0);
    }
  }

  // Runs when a live chat:new event arrives
  async function reload(incoming) {
    await loadMessages(selected);
    const matchesChannel =
      !incoming ||
      (selected === 'group' && !incoming.to) ||
      (selected !== 'group' &&
        (String(incoming.from?._id || incoming.from) === selected ||
          String(incoming.to?._id || incoming.to) === selected));

    if (matchesChannel && isGroupMember) {
      try {
        await markRead(id);
        setUnread(0);
      } catch {
        // ignore read sync error
      }
    } else if (isGroupMember) {
      loadUnread();
    }
  }

  useGroupSocket(id, 'chat:new', reload);

  useEffect(() => {
    let active = true;
    setSelected('group');
    setMessages([]);
    setError('');

    async function start() {
      try {
        const [groupRes, fileRes] = await Promise.all([getGroup(id), getFiles(id)]);
        if (!active) return;

        const group = groupRes.data.group || groupRes.data;
        const everyone = [...(group.members || []), group.leader, group.supervisor].filter(Boolean);
        const memberSet = new Set(everyone.map((p) => String(p._id || p)));
        const inGroup = Boolean(myId && memberSet.has(myId));
        setIsGroupMember(inGroup);

        const seen = new Set();
        const list = [];
        everyone.forEach((person) => {
          const personId = String(person._id || person);
          if (personId === myId || seen.has(personId)) return;
          seen.add(personId);
          list.push({ _id: personId, name: person.name || 'Member' });
        });
        setPeople(list);
        setFiles(fileRes.data || []);

        if (inGroup) {
          await markRead(id);
          if (active) setUnread(0);
        }
      } catch (err) {
        if (active) setError(errorText(err, 'Could not load the chat'));
      }
    }
    start();
    return () => {
      active = false;
    };
  }, [id, myId]);

  useEffect(() => {
    loadMessages(selected);
  }, [id, selected]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function send(e) {
    e.preventDefault();
    if (!text.trim() || !isGroupMember) return;
    setError('');
    setBusy(true);
    const body = { text, file: fileId || undefined };
    try {
      if (selected === 'group') await sendGroupMessage(id, body);
      else await sendDirectMessage(id, selected, body);
      setText('');
      setFileId('');
      await loadMessages(selected);
    } catch (err) {
      setError(errorText(err, 'Could not send the message'));
    } finally {
      setBusy(false);
    }
  }

  async function remove(messageId) {
    setError('');
    try {
      await deleteMessage(messageId);
      await loadMessages(selected);
    } catch (err) {
      setError(errorText(err, 'Could not delete the message'));
    }
  }

  const tab = (active) =>
    `block w-full rounded px-3 py-2 text-left text-sm ${active ? 'bg-blue-600 text-white' : 'hover:bg-slate-100'}`;

  return (
    <div className="mx-auto flex flex-col md:flex-row max-w-5xl gap-4">
      <aside className="w-full md:w-52 shrink-0 space-y-1 rounded-xl border bg-white p-2">
        <button type="button" className={tab(selected === 'group')} onClick={() => setSelected('group')}>
          Group channel{' '}
          {unread > 0 && (
            <span className="ml-1 rounded-full bg-red-500 px-2 text-xs text-white">{unread}</span>
          )}
        </button>
        {isGroupMember && (
          <>
            <p className="px-3 pt-2 text-xs uppercase text-slate-500">Direct messages</p>
            {people.map((person) => (
              <button
                key={person._id}
                type="button"
                className={tab(selected === person._id)}
                onClick={() => setSelected(person._id)}
              >
                {person.name}
              </button>
            ))}
          </>
        )}
      </aside>

      <section className="flex h-[70vh] flex-1 flex-col rounded-xl border bg-white">
        {error && <p className="bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 && <p className="text-sm text-slate-500">No messages yet.</p>}
          {messages.map((message) => {
            const mine = myId && String(message.from?._id) === myId;
            return (
              <div key={message._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-md rounded-lg p-3 text-sm ${mine ? 'bg-blue-50' : 'bg-slate-100'}`}>
                  <p className="mb-1 text-xs text-slate-500">
                    {message.from?.name} {new Date(message.createdAt).toLocaleString()}
                  </p>
                  {message.deleted ? (
                    <p className="italic text-slate-400">This message was deleted</p>
                  ) : (
                    <>
                      <p className="whitespace-pre-line">{renderText(message.text, id)}</p>
                      {message.file && (
                        <Link
                          to={`/groups/${id}/files`}
                          className="mt-1 inline-block rounded bg-white px-2 py-1 text-xs text-blue-600"
                        >
                          {message.file.name} (v{message.file.version})
                        </Link>
                      )}
                      {mine && (
                        <button
                          type="button"
                          onClick={() => remove(message._id)}
                          className="mt-1 block text-xs text-red-600 hover:underline"
                        >
                          Delete
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {isGroupMember ? (
          <form onSubmit={send} className="flex flex-wrap items-center gap-2 border-t p-3">
            <input
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Write a message"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <select
              className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
              value={fileId}
              onChange={(e) => setFileId(e.target.value)}
            >
              <option value="">No file</option>
              {files.map((file) => (
                <option key={file._id} value={file._id}>
                  {file.name} (v{file.version})
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busy || !text.trim()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy ? 'Sending...' : 'Send'}
            </button>
          </form>
        ) : (
          <div className="border-t bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
            Read-only view of the group channel.
          </div>
        )}
      </section>
    </div>
  );
}
