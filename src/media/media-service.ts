import { getStorageStatus, isQuotaExceeded, assertStorageAvailable } from '@/db/storage';
import { createBase } from '@/domain/base';
import type { AnexoMedia } from '@/domain/entities';
import { NotFoundError, StorageQuotaError } from '@/domain/errors';
import { sha256Hex } from '@/domain/hash';
import type { AnexosMediaRepository } from '@/repositories/anexos-repository';
import { readImageDimensions } from './image';

export interface SaveMediaInput {
  entidadeTipo: string;
  entidadeId: string;
  file: Blob;
  nomeOriginal: string;
}

export class MediaService {
  constructor(private readonly anexos: AnexosMediaRepository) {}

  async save(input: SaveMediaInput): Promise<AnexoMedia> {
    if (!input.entidadeTipo.trim() || !input.entidadeId.trim()) throw new Error('O anexo precisa de entidade e identificador.');
    if (!input.nomeOriginal.trim()) throw new Error('O anexo precisa de um nome.');
    await assertStorageAvailable(input.file.size);
    const hashSha256 = await sha256Hex(new Uint8Array(await input.file.arrayBuffer()));
    const dimensions = await readImageDimensions(input.file);
    const record: AnexoMedia = {
      ...createBase(),
      entidadeTipo: input.entidadeTipo,
      entidadeId: input.entidadeId,
      tipoMime: input.file.type || 'application/octet-stream',
      nomeOriginal: input.nomeOriginal,
      tamanhoBytes: input.file.size,
      hashSha256,
      largura: dimensions?.width ?? null,
      altura: dimensions?.height ?? null,
      blob: input.file
    };
    try {
      return await this.anexos.create(record);
    } catch (error) {
      if (isQuotaExceeded(error)) {
        const status = await getStorageStatus();
        throw new StorageQuotaError(
          'O navegador recusou o anexo por falta de espaço. Liberta espaço ou exporta um backup.',
          status.usage,
          status.quota
        );
      }
      throw error;
    }
  }

  async read(id: string): Promise<AnexoMedia> {
    const anexo = await this.anexos.findById(id);
    if (!anexo) throw new NotFoundError(`Anexo ${id} não encontrado.`);
    return anexo;
  }

  async remove(id: string): Promise<AnexoMedia> {
    return this.anexos.softDelete(id);
  }
}
