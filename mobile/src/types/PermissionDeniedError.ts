export type Permission = 'microphone' | 'mediaLibrary';

/** OS権限(マイク等)が拒否されている場合にスローするエラー。 */
export class PermissionDeniedError extends Error {
  constructor(public permission: Permission) {
    super(`権限が許可されていません: ${permission}`);
    this.name = 'PermissionDeniedError';
  }
}
