import * as XLSX from "xlsx";

type SpreadsheetRow = string[];

interface RosterColumns {
	studentId: number;
	fullName: number;
	givenName: number;
	lastName: number;
	middleName: number;
	extName: number;
}

interface RosterHeader {
	rowIndex: number;
	columns: RosterColumns;
}

function cleanValue(value: unknown): string {
	const text = String(value ?? "").trim();

	if (/^(n\/a|na|null|none|-|—)$/i.test(text)) {
		return "";
	}

	return text.replace(/\s+/g, " ");
}

function normalizeHeader(value: unknown): string {
	return cleanValue(value)
		.replace(/^\uFEFF/, "")
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, "");
}

function findColumn(headers: string[], aliases: string[]): number {
	return headers.findIndex((header) => aliases.includes(header));
}

function findHeaders(rows: SpreadsheetRow[]): RosterHeader | null {
	const scanLimit = Math.min(rows.length, 50);

	for (let i = 0; i < scanLimit; i++) {
		const current = rows[i] ?? [];
		const next = rows[i + 1] ?? [];

		// Support both single-row and two-row headers.
		const candidates = [
			{
				rowIndex: i,
				headers: current.map(normalizeHeader),
			},
			{
				rowIndex: i + 1,
				headers: Array.from(
					{
						length: Math.max(current.length, next.length),
					},
					(_, index) => normalizeHeader(next[index]) || normalizeHeader(current[index]),
				),
			},
		];

		for (const candidate of candidates) {
			const headers = candidate.headers;

			const columns: RosterColumns = {
				studentId: findColumn(headers, [
					"STUDENTID",
					"STUDENTIDNO",
					"STUDENTIDNUMBER",
					"STUDENTNUMBER",
					"STUDENTNO",
					"IDNUMBER",
				]),

				fullName: findColumn(headers, ["NAME", "FULLNAME", "STUDENTNAME"]),

				givenName: findColumn(headers, ["GIVENNAME", "FIRSTNAME", "GIVENNAMES"]),

				lastName: findColumn(headers, ["LASTNAME", "SURNAME", "FAMILYNAME"]),

				middleName: findColumn(headers, ["MIDDLENAME", "MIDDLEINITIAL", "MI"]),

				extName: findColumn(headers, ["EXTNAME", "EXTENSIONNAME", "NAMEEXTENSION", "SUFFIX"]),
			};

			const hasStudentId = columns.studentId !== -1;

			const hasFullName = columns.fullName !== -1;

			const hasSeparateNames = columns.givenName !== -1 && columns.lastName !== -1;

			if (hasStudentId && (hasFullName || hasSeparateNames)) {
				return {
					rowIndex: candidate.rowIndex,
					columns,
				};
			}
		}
	}

	return null;
}

function buildFullName(row: SpreadsheetRow, columns: RosterColumns): string {
	const givenName = cleanValue(row[columns.givenName]);

	const lastName = cleanValue(row[columns.lastName]);

	const middleName = cleanValue(row[columns.middleName]);

	const extName = cleanValue(row[columns.extName]);

	// Prefer separate student name columns when available.
	if (columns.givenName !== -1 && columns.lastName !== -1) {
		if (!givenName || !lastName) {
			return "";
		}

		const remainingNames = [givenName, middleName, extName].filter(Boolean).join(" ");

		return `${lastName}, ${remainingNames}`;
	}

	if (columns.fullName !== -1) {
		return cleanValue(row[columns.fullName]);
	}

	return "";
}

export async function normalizeStudentRoster(file: File): Promise<File> {
	const buffer = await file.arrayBuffer();

	const workbook = XLSX.read(buffer, {
		type: "array",
	});

	// Prefer Annex 1 when importing TES spreadsheets.
	const sheetNames = [...workbook.SheetNames].sort(
		(a, b) => Number(normalizeHeader(b) === "ANNEX1") - Number(normalizeHeader(a) === "ANNEX1"),
	);

	for (const sheetName of sheetNames) {
		const worksheet = workbook.Sheets[sheetName];

		if (!worksheet) continue;

		const rows = XLSX.utils.sheet_to_json<SpreadsheetRow>(worksheet, {
			header: 1,
			defval: "",
			raw: false,
			blankrows: true,
		});

		const header = findHeaders(rows);

		if (!header) continue;

		const output: string[][] = [["Student ID No.", "Name"]];

		for (let i = header.rowIndex + 1; i < rows.length; i++) {
			const row = rows[i];

			if (!row) continue;

			const studentId = cleanValue(row[header.columns.studentId]);

			const name = buildFullName(row, header.columns);

			// Ignore empty rows and incomplete records.
			if (!studentId || !name) continue;

			// Ignore repeated table headers.
			if (["STUDENTID", "STUDENTIDNO", "STUDENTNUMBER"].includes(normalizeHeader(studentId))) {
				continue;
			}

			output.push([studentId, name]);
		}

		if (output.length <= 1) continue;

		const normalizedSheet = XLSX.utils.aoa_to_sheet(output);

		const csv = XLSX.utils.sheet_to_csv(normalizedSheet, {
			FS: ",",
			RS: "\r\n",
		});

		return new File([csv], "student-roster-normalized.csv", {
			type: "text/csv",
			lastModified: Date.now(),
		});
	}

	throw new Error(
		"No valid student records found. Make sure the file contains Student ID and Name, or Student ID, Given Name, and Last Name columns.",
	);
}
