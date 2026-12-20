function Loading({ text = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center py-10 text-sm text-slate-500 gap-2">
      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
      <span>{text}</span>
    </div>
  );
}

export default Loading;
