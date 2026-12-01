import { defineStore } from "pinia";
import { ref, computed } from "vue";

import { applicationFormService } from "~/services/application-form.service";

import type { FormTemplates, FormVersion, PublishFormPayload } from "~/types/application-form";

import { parseApiError } from "~/utils/api-error";

export const useApplicationFormStore = defineStore("application-form", () => {
	/* =========================
			 STATE
		========================= */

	const templates = ref<FormTemplates | null>(null);

	const versions = ref<FormVersion[]>([]);

	const selected = ref<FormVersion | null>(null);

	const offeringId = ref("");

	const isLoading = ref(false);

	const isSaving = ref(false);

	const error = ref<ReturnType<typeof parseApiError> | null>(null);

	let request = 0;

	/* =========================
			 COMPUTED
		========================= */

	const nextVersion = computed(() => {
		return Math.max(0, ...versions.value.map((version) => version.version)) + 1;
	});

	/* =========================
			 FETCH STARTER TEMPLATES
		========================= */

	async function fetchTemplates() {
		error.value = null;

		try {
			templates.value = await applicationFormService.templates();

			return templates.value;
		} catch (e) {
			error.value = parseApiError(e);

			return null;
		}
	}

	/* =========================
			 FETCH PUBLISHED VERSIONS
		========================= */

	async function fetchVersions(id: string) {
		const token = ++request;

		offeringId.value = id;
		versions.value = [];
		selected.value = null;

		isLoading.value = true;
		error.value = null;

		try {
			const result = await applicationFormService.index(id);

			// Ignore stale requests when switching offerings.
			if (token !== request) {
				return false;
			}

			versions.value = [...result.data].sort((a, b) => b.version - a.version);

			// Select the highest published version.
			selected.value = versions.value[0] ?? null;

			return true;
		} catch (e) {
			if (token === request) {
				error.value = parseApiError(e);
			}

			return false;
		} finally {
			if (token === request) {
				isLoading.value = false;
			}
		}
	}

	/* =========================
			 SELECT FORM VERSION
		========================= */

	function selectVersion(id: string) {
		selected.value = versions.value.find((version) => version.id === id) ?? null;
	}

	/* =========================
			 PUBLISH FORM VERSION
		========================= */

	async function publish(payload: PublishFormPayload) {
		if (isSaving.value) {
			return null;
		}

		isSaving.value = true;
		error.value = null;

		try {
			const result = await applicationFormService.publish(payload);

			if (offeringId.value === payload.offeringId) {
				await fetchVersions(payload.offeringId);
			}

			return result;
		} catch (e) {
			const failure = parseApiError(e);

			// Refresh versions when publication conflicts.
			if (failure.status === 409 && offeringId.value === payload.offeringId) {
				await fetchVersions(payload.offeringId);
			}

			error.value = failure;

			return null;
		} finally {
			isSaving.value = false;
		}
	}

	return {
		// State
		templates,
		versions,
		selected,
		offeringId,
		isLoading,
		isSaving,
		error,

		// Computed
		nextVersion,

		// Actions
		fetchTemplates,
		fetchVersions,
		selectVersion,
		publish,
	};
});
