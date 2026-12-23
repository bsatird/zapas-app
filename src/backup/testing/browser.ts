// The little of a browser that ./files.web.ts and ./marks.web.ts touch.
type Input = {
  tag: 'input';
  type: string;
  accept: string;
  style: { display: string };
  files: Blob[] | null;
  onchange?: () => void;
  oncancel?: () => void;
  click(): void;
  remove(): void;
};
type Link = { tag: 'a'; href: string; download: string; click(): void; remove(): void };

export type ShareSupport = 'files' | 'none' | 'refuses';

export function browser(options: { share?: ShareSupport; closed?: boolean; storage?: 'works' | 'throws' } = {}) {
  const shared: File[] = [];
  const downloads: { name: string; file: Blob }[] = [];
  const attached = new Set<Input | Link>();
  const inputs: Input[] = [];
  const blobs = new Map<string, Blob>();
  const stored = new Map<string, string>();
  const share = options.share ?? 'files';

  const createElement = (tag: string) => {
    if (tag === 'a') {
      const link: Link = {
        tag: 'a',
        href: '',
        download: '',
        click: () => {
          if (attached.has(link)) downloads.push({ name: link.download, file: blobs.get(link.href)! });
        },
        remove: () => void attached.delete(link),
      };
      return link;
    }
    const input: Input = {
      tag: 'input',
      type: '',
      accept: '',
      style: { display: '' },
      files: null,
      click: () => void inputs.push(input),
      remove: () => void attached.delete(input),
    };
    return input;
  };

  const navigator =
    share === 'none'
      ? {}
      : {
          canShare: (data: { files?: File[] }) => !!data.files?.length,
          share: async (data: { files: File[] }) => {
            if (options.closed) throw Object.assign(new Error('closed'), { name: 'AbortError' });
            if (share === 'refuses') throw Object.assign(new Error('denied'), { name: 'NotAllowedError' });
            shared.push(...data.files);
          },
        };

  const fail = () => {
    throw new Error('storage is off');
  };
  const localStorage =
    options.storage === 'throws'
      ? { getItem: fail, setItem: fail, removeItem: fail }
      : {
          getItem: (key: string) => stored.get(key) ?? null,
          setItem: (key: string, value: string) => void stored.set(key, value),
          removeItem: (key: string) => void stored.delete(key),
        };

  Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: localStorage, configurable: true });
  Object.assign(globalThis, {
    document: { createElement, body: { appendChild: (node: Input | Link) => void attached.add(node) } },
  });
  URL.createObjectURL = (blob: Blob) => {
    const url = `blob:${blobs.size}`;
    blobs.set(url, blob);
    return url;
  };
  URL.revokeObjectURL = () => {};

  const open = () => inputs.at(-1)!;
  return {
    shared,
    downloads,
    attached,
    stored,
    input: open,
    /** The learner picks a file in the sheet the input opened. */
    choose(text: string) {
      open().files = [new Blob([text])];
      open().onchange!();
    },
    /** The learner closes the sheet. */
    close() {
      open().oncancel!();
    },
  };
}
