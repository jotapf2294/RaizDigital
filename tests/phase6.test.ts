import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackupService } from '@/backup/backup-service';
import { BACKUP_MANIFEST_FILE, canonicalJson } from '@/backup/backup-format';
import { readTextFile, strToU8, unzipFiles, zipFiles } from '@/backup/zip';
import { RaizDigitalDatabase } from '@/db/database';
import { createBase } from '@/domain/base';
import type { AnexoMedia, Horta, WikiPlanta } from '@/domain/entities';
import { sha256Hex } from '@/domain/hash';
import { searchTokens } from '@/domain/search';
import { createRepositories, type Repositories } from '@/repositories';

function makeHorta(overrides: Partial<Horta> = {}): Horta {
  return {
    ...createBase(),
    nome: 'Horta de teste',
    descricao: null,
    localizacao: null,
    areaM2: 10,
    tipo: 'horta',
    ...overrides
  };
}

function makeWiki(overrides: Partial<WikiPlanta> = {}): WikiPlanta {
  return {
    ...createBase(),
    nomeComum: 'Tomate',
    nomeCientifico: 'Solanum lycopersicum',
    familia: 'Solanaceae',
    categoria: 'Hortícola',
    ciclo: 'Anual',
    descricao: 'Fruto vermelho',
    epocaSementeira: null,
    epocaPlantacao: null,
    espacamento: null,
    luz: null,
    rega: null,
    solo: null,
    ph: null,
    faseLunarIdeal: null,
    adubacaoRecomendada: null,
    germinacao: null,
    diasAteColheita: null,
    companheirismo: null,
    pragas: [],
    tags: ['teste'],
    fontes: [],
    ...overrides
  };
}

describe('FASE 6 backup/restore e stresse', () => {
  let db: RaizDigitalDatabase;
  let repos: Repositories;
  let service: BackupService;

  beforeEach(async () => {
    db = new RaizDigitalDatabase(`raiz-digital-phase6-${crypto.randomUUID()}`);
    await db.open();
    repos = createRepositories(db);
    service = new BackupService(db, repos.backups);
  });

  afterEach(async () => {
    const name = db.name;
    db.close();
    await Dexie.delete(name);
  });

  it('não regista snapshot se a criação do ZIP falhar', async () => {
    const failing = new BackupService(db, repos.backups, {
      zip: async () => {
        throw new Error('falha no zip');
      }
    });
    await repos.hortas.create(makeHorta());
    await expect(failing.exportToZip()).rejects.toThrow(/falha no zip/);
    expect(await db.backupsLog.count()).toBe(0);
  });

  it('faz rollback atómico quando o import falha a meio', async () => {
    const horta = await repos.hortas.create(makeHorta({ nome: 'Horta estável' }));
    const plant = await repos.wiki.saveWithRevision(makeWiki(), 'teste', 'criação');
    const artifact = await service.exportToZip();
    const preview = await service.previewBackup(artifact.bytes, artifact.fileName);
    const before = {
      hortas: await db.hortas.count(),
      wiki: await db.wikiPlantas.count(),
      logs: await db.backupsLog.count()
    };

    const failImport = () => {
      throw new Error('falha no import');
    };
    db.wikiPlantas.hook('creating', failImport);
    try {
      await expect(service.restore(preview, 'replace')).rejects.toThrow(/falha no import/);
    } finally {
      db.wikiPlantas.hook('creating').unsubscribe(failImport);
    }

    expect(await db.hortas.count()).toBe(before.hortas);
    expect(await db.wikiPlantas.count()).toBe(before.wiki);
    expect(await db.backupsLog.count()).toBe(before.logs);
    expect(await db.hortas.get(horta.id)).toBeTruthy();
    expect(await db.wikiPlantas.get(plant.id)).toBeTruthy();
  });

  it('resolve conflitos no merge por updatedAt', async () => {
    const horta = await repos.hortas.create(makeHorta({ nome: 'Original', updatedAt: '2026-12-23T12:00:00.000Z' }));
    const artifact = await service.exportToZip();
    const preview = await service.previewBackup(artifact.bytes, artifact.fileName);

    await db.hortas.put({ ...horta, nome: 'Local alterado' });
    const first = await service.restore(preview, 'merge');
    expect(first.conflicts.some(conflict => conflict.table === 'hortas' && conflict.id === horta.id)).toBe(true);
    expect((await db.hortas.get(horta.id))?.nome).toBe('Local alterado');

    await db.hortas.put({ ...(await db.hortas.get(horta.id))!, updatedAt: '2026-12-22T12:00:00.000Z' });
    const second = await service.restore(preview, 'merge');
    expect(second.merged).toBeGreaterThan(0);
    expect((await db.hortas.get(horta.id))?.nome).toBe('Original');
  });

  it('deteta corrupção num ficheiro de media', async () => {
    const horta = await repos.hortas.create(makeHorta());
    const blob = new Blob(['fotografia local'], { type: 'text/plain' });
    const anexo: AnexoMedia = {
      ...createBase(),
      entidadeTipo: 'horta',
      entidadeId: horta.id,
      tipoMime: blob.type,
      nomeOriginal: 'foto.txt',
      tamanhoBytes: blob.size,
      hashSha256: await sha256Hex(new Uint8Array(await blob.arrayBuffer())),
      largura: null,
      altura: null,
      blob,
      thumbnail: null
    };
    await repos.anexos.create(anexo);
    const artifact = await service.exportToZip();
    const files = unzipFiles(artifact.bytes);
    const manifest = JSON.parse(readTextFile(files, BACKUP_MANIFEST_FILE)) as { mediaFiles: Array<{ path: string }> };
    const mediaPath = manifest.mediaFiles[0].path;
    const tampered = Uint8Array.from(files[mediaPath]);
    tampered[0] ^= 0xff;
    files[mediaPath] = tampered;
    const tamperedZip = await zipFiles(files);
    await expect(service.previewBackup(tamperedZip, 'corrompido.zip')).rejects.toThrow(/Checksum inválido para media/);
  });

  it('exporta e restaura Wiki com mais de 1000 plantas', async () => {
    const rows: WikiPlanta[] = Array.from({ length: 1005 }, (_, index) => {
      const base = createBase();
      const nome = `Planta ${index}`;
      return {
        ...makeWiki(),
        ...base,
        nomeComum: nome,
        tags: ['teste'],
        searchTokens: searchTokens([nome, 'teste'])
      };
    });
    await db.wikiPlantas.bulkPut(rows);
    const artifact = await service.exportToZip();
    await db.wikiPlantas.clear();
    const preview = await service.previewBackup(artifact.bytes, artifact.fileName);
    await service.restore(preview, 'replace');
    expect(await db.wikiPlantas.count()).toBe(1005);
    const found = await repos.wiki.search('planta', 50);
    expect(found).toHaveLength(50);
    expect(found.every(item => item.nomeComum.startsWith('Planta '))).toBe(true);
  }, 20000);

  it('restaura um backup antigo sem a tabela planos_adubacao (esquema 4)', async () => {
    await repos.hortas.create(makeHorta());
    const artifact = await service.exportToZip();
    const files = unzipFiles(artifact.bytes);
    const manifest = JSON.parse(readTextFile(files, BACKUP_MANIFEST_FILE)) as any;

    // Simula um backup de esquema 4: remove a tabela introduzida na v5
    delete manifest.tables.planos_adubacao;
    delete manifest.recordCounts.planos_adubacao;
    delete manifest.tableChecksums.planos_adubacao;
    manifest.schemaVersion = 4;

    // Recalcula a assinatura global sem a tabela removida
    const { checksum, ...base } = manifest;
    manifest.checksum = await sha256Hex(canonicalJson(base));

    files[BACKUP_MANIFEST_FILE] = strToU8(JSON.stringify(manifest));
    const oldZip = await zipFiles(files);

    const preview = await service.previewBackup(oldZip, 'backup-antigo.zip');
    expect(preview.tables.planos_adubacao).toEqual([]);
    await service.restore(preview, 'replace');
    expect(await db.hortas.count()).toBe(1);
    expect(await db.planosAdubacao.count()).toBe(0);
  });
});
