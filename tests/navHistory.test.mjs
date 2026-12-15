import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const nav = await importTs("src/data/navHistory.ts");
const workTypes = await importTs("src/types/work.ts");

test("push, back, and forward restore modal and series filter states accurately", () => {
	const base = workTypes.DEFAULT_FILTER_STATE;
	const stateLibrary = { tab: "library", filters: base, selectedWorkPath: null };
	const stateModal = {
		tab: "library",
		filters: base,
		selectedWorkPath: "Acervo/HQs/Quarteto Fantástico Vol. 01.md",
	};
	const stateSeries = {
		tab: "library",
		filters: { ...base, series: "Quarteto Fantástico - Edição Definitiva" },
		selectedWorkPath: null,
	};

	let h = nav.createEmptyHistory();
	h = nav.pushHistory(h, stateLibrary, stateModal);
	h = nav.pushHistory(h, stateModal, stateSeries);
	assert.equal(h.back.length, 2);

	const step1 = nav.popBackHistory(h, stateSeries);
	assert.equal(step1.target.selectedWorkPath, stateModal.selectedWorkPath);
	assert.equal(step1.target.filters.series, null);

	const step2 = nav.popBackHistory(step1.nextHistory, step1.target);
	assert.equal(step2.target.selectedWorkPath, null);
	assert.equal(step2.nextHistory.back.length, 0);
	assert.equal(step2.nextHistory.forward.length, 2);

	const fwd1 = nav.popForwardHistory(step2.nextHistory, step2.target);
	assert.equal(fwd1.target.selectedWorkPath, stateModal.selectedWorkPath);
	const fwd2 = nav.popForwardHistory(fwd1.nextHistory, fwd1.target);
	assert.equal(fwd2.target.filters.series, "Quarteto Fantástico - Edição Definitiva");
});
