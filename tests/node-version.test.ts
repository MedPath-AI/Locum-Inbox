import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MIN_NODE_VERSION = [26, 15, 1] as const;

function parseSemver(version: string): [number, number, number] {
	const match = version.trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/);
	if (!match) {
		throw new Error(`Expected exact semver version, got "${version}"`);
	}
	return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemver(
	a: readonly [number, number, number],
	b: readonly [number, number, number],
): number {
	for (let i = 0; i < 3; i++) {
		if (a[i] !== b[i]) {
			return a[i] - b[i];
		}
	}
	return 0;
}

describe("Node 26 runtime pins", () => {
	it("pins .nvmrc to Node >= 26.15.1 and drops Node 22/24", () => {
		const raw = readFileSync(".nvmrc", "utf8").trim();
		const parsed = parseSemver(raw);

		expect(parsed[0]).toBe(26);
		expect(compareSemver(parsed, MIN_NODE_VERSION)).toBeGreaterThanOrEqual(0);
		expect(raw).not.toMatch(/^(?:v)?(?:22|24)\b/);
	});

	it("pins package.json engines.node and @types/node to Node 26", () => {
		const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
		const engineRange: string = packageJson.engines?.node ?? "";

		expect(engineRange).not.toMatch(/\b(?:22|24)\b/);
		const rangeMatch = engineRange.match(/^>=(\d+\.\d+\.\d+)\s+<(\d+)$/);
		expect(rangeMatch).not.toBeNull();
		if (rangeMatch) {
			const minVersion = parseSemver(rangeMatch[1]);
			const maxMajor = Number(rangeMatch[2]);
			expect(minVersion[0]).toBe(26);
			expect(
				compareSemver(minVersion, MIN_NODE_VERSION),
			).toBeGreaterThanOrEqual(0);
			expect(maxMajor).toBe(27);
		}

		const typesNode: string = packageJson.devDependencies?.["@types/node"] ?? "";
		expect(typesNode).toMatch(/^\^26\./);
		expect(typesNode).not.toMatch(/(?:22|24)\./);
	});

	it("pins GitHub workflows to Node >= 26.15.1 without Node 22/24", () => {
		const workflowsDir = ".github/workflows";
		const workflowFiles = readdirSync(workflowsDir).filter((file) =>
			/\.ya?ml$/.test(file),
		);
		expect(workflowFiles.length).toBeGreaterThan(0);

		let setupNodeCount = 0;
		for (const file of workflowFiles) {
			const content = readFileSync(join(workflowsDir, file), "utf8");

			expect(content).not.toMatch(/node-version:\s*['"]?(?:v)?(?:22|24)(?:\.|\b)/);

			if (content.includes("actions/setup-node")) {
				setupNodeCount += 1;
				const versionMatch = content.match(
					/node-version:\s*['"]?(\d+\.\d+\.\d+)['"]?/,
				);
				const versionFileMatch = content.match(
					/node-version-file:\s*['"]?\.nvmrc['"]?/,
				);

				expect(
					versionMatch !== null || versionFileMatch !== null,
					`${file} must pin node-version >= 26.15.1 or node-version-file: .nvmrc`,
				).toBe(true);

				if (versionMatch) {
					const parsed = parseSemver(versionMatch[1]);
					expect(parsed[0]).toBe(26);
					expect(
						compareSemver(parsed, MIN_NODE_VERSION),
					).toBeGreaterThanOrEqual(0);
				}
			}
		}

		expect(setupNodeCount).toBeGreaterThan(0);
	});
});
