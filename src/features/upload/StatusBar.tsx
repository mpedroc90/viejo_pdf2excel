export function StatusBar({ status, error }: { status: string; error: string }) {
  return (
    <>
      <div id="status" className="status" hidden={!status}>
        <span className="spinner"></span><span id="status-text">{status}</span>
      </div>
      <div id="error" className="error" hidden={!error}>{error}</div>
    </>
  );
}
