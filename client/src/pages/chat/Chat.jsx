import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import useGroupSocket from '../../hooks/useGroupSocket.js';
import {
  getMe,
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
  const [me, setMe] = useState(null);
  const [people, setPeople] = useState([]);
  const [files, setFiles] = useState([]);
  const [selected, setSelected] = useState('group');
  const [messages, setMessages] = useState([]);
  const [unread, setUnread] = useState(0);
  const [text, setText] = useState('');
  const [fileId, setFileId] = useState('');
  const [error, setError] = useState('');

  async function loadMessages() {
    try {
      const res = selected === 'group' ? await getGroupMessages(id) : await getDirectMessages(id, selected);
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
    } catch (err) {
      setUnread(0);
    }
  }

  // Runs when a live chat:new event arrives
  async function reload() {
    await loadMessages();
    try {
      await markRead(id);
      setUnread(0);
    } catch (err) {
      setUnread(0);
    }
  }

  useGroupSocket(id, 'chat:new', reload);

  useEffect(() => {
    async function start() {
      try {
        const meRes = await getMe();
        const user = meRes.data.user || meRes.data;
        const myId = String(user._id || user.id);
        setMe({ _id: myId });

        const groupRes = await getGroup(id);
        const group = groupRes.data.group || groupRes.data;
        const everyone = [...(group.members || []), group.leader, group.supervisor].filter(Boolean);
        const seen = {};
        const list = [];
        everyone.forEach((person) => {
          const personId = String(person._id || person);
          if (personId === myId || seen[personId]) return;
          seen[personId] = true;
          list.push({ _id: personId, name: person.name || 'Member' });
        });
        setPeople(list);

        const fileRes = await getFiles(id);
        setFiles(fileRes.data);
      } catch (err) {
        setError(errorText(err, 'Could not load the chat'));
      }
      await loadUnread();
      try {
        await markRead(id);
      } catch (err) {
        setError(errorText(err, 'Could not mark messages as read'));
      }
    }
    start();
  }, [id]);

  useEffect(() => {
    loadMessages();
  }, [id, selected]);

  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setError('');
    const body = { text, file: fileId || undefined };
    try {
      if (selected === 'group') await sendGroupMessage(id, body);
      else await sendDirectMessage(id, selected, body);
      setText('');
      setFileId('');
      loadMessages();
    } catch (err) {
      setError(errorText(err, 'Could not send the message'));
    }
  }

  async function remove(messageId) {
    try {
      await deleteMessage(messageId);
      loadMessages();
    } catch (err) {
      setError(errorText(err, 'Could not delete the message'));
    }
  }

  const tab = (active) =>
    `block w-full rounded px-3 py-2 text-left text-sm ${active ? 'bg-blue-600 text-white' : 'hover:bg-gray-100'}`;

  return (
    <div className="mx-auto flex max-w-5xl gap-4 p-4">
      <aside className="w-48 space-y-1 rounded border border-gray-200 bg-white p-2">
        <button className={tab(selected === 'group')} onClick={() => setSelected('group')}>
          Group channel {unread > 0 && <span className="ml-1 rounded-full bg-red-500 px-2 text-xs text-white">{unread}</span>}
        </button>
        <p className="px-3 pt-2 text-xs uppercase text-gray-500">Direct messages</p>
        {people.map((person) => (
          <button key={person._id} className={tab(selected === person._id)} onClick={() => setSelected(person._id)}>
            {person.name}
          </button>
        ))}
      </aside>

      <section className="flex h-[70vh] flex-1 flex-col rounded border border-gray-200 bg-white">
        {error && <p className="bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.length === 0 && <p className="text-sm text-gray-500">No messages yet.</p>}
          {messages.map((message) => {
            const mine = me && String(message.from?._id) === me._id;
            return (
              <div key={message._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-md rounded p-3 text-sm ${mine ? 'bg-blue-50' : 'bg-gray-100'}`}>
                  <p className="mb-1 text-xs text-gray-500">
                    {message.from?.name} {new Date(message.createdAt).toLocaleString()}
                  </p>
                  {message.deleted ? (
                    <p className="italic text-gray-400">This message was deleted</p>
                  ) : (
                    <>
                      <p className="whitespace-pre-line">{renderText(message.text, id)}</p>
                      {message.file && (
                        <Link to={`/groups/${id}/files`} className="mt-1 inline-block rounded bg-white px-2 py-1 text-xs text-blue-600">
                          {message.file.name} (v{message.file.version})
                        </Link>
                      )}
                      {mine && (
                        <button onClick={() => remove(message._id)} className="mt-1 block text-xs text-red-600">
                          Delete
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={send} className="flex flex-wrap items-center gap-2 border-t border-gray-200 p-3">
          <input
            className="min-w-0 flex-1 rounded border border-gray-300 px-3 py-2 text-sm"
            placeholder="Write a message"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <select className="rounded border border-gray-300 px-2 py-2 text-sm" value={fileId} onChange={(e) => setFileId(e.target.value)}>
            <option value="">No file</option>
            {files.map((file) => (
              <option key={file._id} value={file._id}>
                {file.name} (v{file.version})
              </option>
            ))}
          </select>
          <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-sm text-white">Send</button>
        </form>
      </section>
    </div>
  );
}