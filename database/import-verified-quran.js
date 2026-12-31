// Imports a verified, licensed Quran dataset without changing its text.
// Usage: node database/import-verified-quran.js path/to/verified-quran-dataset.json
const fs = require("fs");
const path = require("path");
const sql = require("mssql");

function loadLocalEnv() {
  const envPath = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].trim();
  }
}

function fail(message) { throw new Error(message); }

function validate(dataset) {
  if (!dataset?.source?.verified) fail("Dataset source must be explicitly verified.");
  for (const field of ["name", "license", "licenseUrl", "version", "sha256"]) {
    if (typeof dataset.source[field] !== "string" || !dataset.source[field].trim()) fail(`Missing source.${field}.`);
  }
  if (!/^[a-f0-9]{64}$/i.test(dataset.source.sha256)) fail("source.sha256 must be a SHA-256 hash.");
  if (!Array.isArray(dataset.surahs) || dataset.surahs.length !== 114) fail("Dataset must contain exactly 114 Surahs.");
  const seenSurahs = new Set();
  for (let index = 0; index < dataset.surahs.length; index += 1) {
    const surah = dataset.surahs[index];
    if (surah.number !== index + 1 || seenSurahs.has(surah.number)) fail(`Invalid Surah number at index ${index}.`);
    seenSurahs.add(surah.number);
    for (const field of ["arabicName", "transliteration", "englishName"]) {
      if (typeof surah[field] !== "string" || !surah[field].trim()) fail(`Missing Surah ${surah.number} ${field}.`);
    }
    if (!Number.isInteger(surah.ayahCount) || surah.ayahCount < 1 || !Array.isArray(surah.ayahs) || surah.ayahs.length !== surah.ayahCount) fail(`Ayah count mismatch for Surah ${surah.number}.`);
    const seenAyahs = new Set();
    for (let ayahIndex = 0; ayahIndex < surah.ayahs.length; ayahIndex += 1) {
      const ayah = surah.ayahs[ayahIndex];
      if (ayah.number !== ayahIndex + 1 || seenAyahs.has(ayah.number)) fail(`Invalid ayah number in Surah ${surah.number}.`);
      if (typeof ayah.arabicText !== "string" || !ayah.arabicText || typeof ayah.urduTranslation !== "string" || !ayah.urduTranslation) fail(`Missing exact text in Surah ${surah.number}, ayah ${ayah.number}.`);
      seenAyahs.add(ayah.number);
    }
  }
  if (dataset.rukus !== undefined && !Array.isArray(dataset.rukus)) fail("dataset.rukus must be an array when provided.");
  if (dataset.rukus) {
    const previousEndBySurah = new Map();
    const localRukuNumbers = new Map();
    for (let index = 0; index < dataset.rukus.length; index += 1) {
      const ruku = dataset.rukus[index];
      const surah = dataset.surahs[ruku.surahNumber - 1];
      const expectedNumber = (localRukuNumbers.get(ruku.surahNumber) ?? 0) + 1;
      if (!surah || ruku.number !== expectedNumber || !Number.isInteger(ruku.startAyah) || !Number.isInteger(ruku.endAyah) || ruku.startAyah < 1 || ruku.endAyah < ruku.startAyah || ruku.endAyah > surah.ayahCount) fail(`Invalid Ruku range at index ${index}.`);
      if (ruku.startAyah <= (previousEndBySurah.get(ruku.surahNumber) ?? 0)) fail(`Overlapping or unordered Ruku range in Surah ${ruku.surahNumber}.`);
      previousEndBySurah.set(ruku.surahNumber, ruku.endAyah);
      localRukuNumbers.set(ruku.surahNumber, expectedNumber);
    }
  }
  if (dataset.juzs !== undefined && (!Array.isArray(dataset.juzs) || dataset.juzs.length !== 30)) fail("dataset.juzs must contain exactly 30 starts when provided.");
  if (dataset.juzs) {
    let previousStart = 0;
    for (let index = 0; index < dataset.juzs.length; index += 1) {
      const juz = dataset.juzs[index];
      const surah = dataset.surahs[juz.surahNumber - 1];
      const absoluteStart = surah ? dataset.surahs.slice(0, juz.surahNumber - 1).reduce((total, item) => total + item.ayahCount, 0) + juz.startAyah : 0;
      if (juz.number !== index + 1 || !surah || !Number.isInteger(juz.startAyah) || juz.startAyah < 1 || juz.startAyah > surah.ayahCount || absoluteStart <= previousStart) fail(`Invalid Juz start at index ${index}.`);
      previousStart = absoluteStart;
    }
  }
}

async function insertRukus(transaction, sourceId, rukus) {
  for (const ruku of rukus) {
    const request = new sql.Request(transaction);
    request.input("number", sql.SmallInt, ruku.number).input("sourceId", sql.Int, sourceId).input("surahNumber", sql.TinyInt, ruku.surahNumber).input("startAyah", sql.SmallInt, ruku.startAyah).input("endAyah", sql.SmallInt, ruku.endAyah);
    await request.query("INSERT INTO dbo.quran_rukus (ruku_number, source_id, surah_number, start_ayah, end_ayah) VALUES (@number, @sourceId, @surahNumber, @startAyah, @endAyah)");
  }
}

async function insertJuzs(transaction, sourceId, juzs) {
  for (const juz of juzs) {
    const request = new sql.Request(transaction);
    request.input("number", sql.TinyInt, juz.number).input("sourceId", sql.Int, sourceId).input("surahNumber", sql.TinyInt, juz.surahNumber).input("startAyah", sql.SmallInt, juz.startAyah);
    await request.query("INSERT INTO dbo.quran_juzs (juz_number, source_id, surah_number, start_ayah) VALUES (@number, @sourceId, @surahNumber, @startAyah)");
  }
}

async function main() {
  loadLocalEnv();
  const filePath = process.argv[2];
  if (!filePath) fail("Pass the verified dataset JSON path as the first argument.");
  const dataset = JSON.parse(fs.readFileSync(path.resolve(filePath), "utf8"));
  validate(dataset);
  const pool = await sql.connect({ server: process.env.DB_SERVER || "127.0.0.1", port: Number(process.env.DB_PORT || 1433), user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE || "alimNext", options: { encrypt: false, trustServerCertificate: true } });
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    await new sql.Request(transaction).query("IF COL_LENGTH(N'dbo.quran_dataset_sources', N'copyright_notice') IS NULL ALTER TABLE dbo.quran_dataset_sources ADD copyright_notice NVARCHAR(MAX) NULL");
    const request = new sql.Request(transaction);
    request.input("sourceName", sql.NVarChar(255), dataset.source.name);
    request.input("licenseName", sql.NVarChar(255), dataset.source.license);
    request.input("licenseUrl", sql.NVarChar(1000), dataset.source.licenseUrl);
    request.input("version", sql.NVarChar(100), dataset.source.version);
    request.input("sha256", sql.Char(64), dataset.source.sha256.toLowerCase());
    request.input("copyrightNotice", sql.NVarChar(sql.MAX), dataset.source.copyrightNotice || null);
    const existing = await request.query("SELECT id FROM dbo.quran_dataset_sources WHERE source_name=@sourceName AND version=@version AND sha256=@sha256");
    if (existing.recordset.length) {
      if (!dataset.rukus?.length) fail("This exact dataset version is already imported.");
      const sourceId = existing.recordset[0].id;
      const rukuRequest = new sql.Request(transaction);
      rukuRequest.input("sourceId", sql.Int, sourceId);
      await rukuRequest.query("DELETE FROM dbo.quran_rukus WHERE source_id=@sourceId");
      await insertRukus(transaction, sourceId, dataset.rukus);
      if (dataset.juzs?.length) {
        const juzRequest = new sql.Request(transaction);
        juzRequest.input("sourceId", sql.Int, sourceId);
        await juzRequest.query("DELETE FROM dbo.quran_juzs WHERE source_id=@sourceId");
        await insertJuzs(transaction, sourceId, dataset.juzs);
      }
      await transaction.commit();
      console.log(`Updated ${dataset.rukus.length} verified Ruku boundaries${dataset.juzs?.length ? ` and ${dataset.juzs.length} Juz starts` : ""} for ${dataset.source.name} ${dataset.source.version}`);
      return;
    }
    const source = await request.query("INSERT INTO dbo.quran_dataset_sources (source_name, license_name, license_url, version, sha256, copyright_notice, is_verified) OUTPUT INSERTED.id VALUES (@sourceName, @licenseName, @licenseUrl, @version, @sha256, @copyrightNotice, 1)");
    const sourceId = source.recordset[0].id;
    for (const surah of dataset.surahs) {
      const surahRequest = new sql.Request(transaction);
      surahRequest.input("number", sql.TinyInt, surah.number).input("sourceId", sql.Int, sourceId).input("arabicName", sql.NVarChar(255), surah.arabicName).input("transliteration", sql.NVarChar(255), surah.transliteration).input("englishName", sql.NVarChar(255), surah.englishName).input("ayahCount", sql.SmallInt, surah.ayahCount);
      await surahRequest.query("INSERT INTO dbo.quran_surahs (surah_number, source_id, arabic_name, transliteration, english_name, ayah_count) VALUES (@number, @sourceId, @arabicName, @transliteration, @englishName, @ayahCount)");
      for (const ayah of surah.ayahs) {
        const ayahRequest = new sql.Request(transaction);
        ayahRequest.input("surahNumber", sql.TinyInt, surah.number).input("ayahNumber", sql.SmallInt, ayah.number).input("arabicText", sql.NVarChar(sql.MAX), ayah.arabicText).input("urduTranslation", sql.NVarChar(sql.MAX), ayah.urduTranslation);
        await ayahRequest.query("INSERT INTO dbo.quran_ayahs (surah_number, ayah_number, arabic_text, urdu_translation) VALUES (@surahNumber, @ayahNumber, @arabicText, @urduTranslation)");
      }
    }
    if (dataset.rukus?.length) await insertRukus(transaction, sourceId, dataset.rukus);
    if (dataset.juzs?.length) await insertJuzs(transaction, sourceId, dataset.juzs);
    await transaction.commit();
    console.log(`Imported verified dataset: ${dataset.source.name} ${dataset.source.version}`);
  } catch (error) { await transaction.rollback(); throw error; } finally { await pool.close(); }
}

main().catch((error) => { console.error(error.message || error); process.exit(1); });
