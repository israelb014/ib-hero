// Share a generated PNG result card: Capacitor Share on Android, Web Share API, else download.
import { platform } from './platform';

export async function sharePng(canvas: HTMLCanvasElement, text: string): Promise<'shared' | 'saved' | 'cancel'> {
  const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), 'image/png'));
  const name = 'ib-hero-result.png';
  if (platform() === 'android') {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const b64 = canvas.toDataURL('image/png').split(',')[1];
    const f = await Filesystem.writeFile({ path: name, data: b64, directory: Directory.Cache });
    await Share.share({ title: 'IB Hero', text, files: [f.uri], dialogTitle: 'שתף תוצאה' });
    return 'shared';
  }
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'IB Hero', text }); return 'shared'; } catch { return 'cancel'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
