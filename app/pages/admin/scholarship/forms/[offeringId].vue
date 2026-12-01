<script setup lang="ts">
import { computed, ref, watch } from "vue";

import ApplicationFormEditor from "~/components/application/ApplicationFormEditor.vue";
import { useApplicationFormStore } from "~/stores/application-form.store";

import type {
	FormDefinition,
	FormVersion,
	ProgramType,
	PublishFormPayload,
} from "~/types/application-form";

definePageMeta({
	layout: "admin",
});

const route = useRoute();
const toast = useToast();
const formStore = useApplicationFormStore();

/* =========================
	 STATE
========================= */

const offeringId = computed(() => {
	const id = route.params.offeringId;

	return typeof id === "string" ? id : "";
});

const programType = ref<ProgramType>("tes");

const definition = ref<FormDefinition | null>(null);

const memoReference = ref("");

const isInitializing = ref(false);

const pageError = ref<string | null>(null);

const showPublishModal = ref(false);

const editorRef = ref<InstanceType<typeof ApplicationFormEditor> | null>(null);

let loadRequest = 0;

const programOptions = [
	{
		label: "Tertiary Education Subsidy (TES)",
		value: "tes",
	},
	{
		label: "Tulong Dunong Program (TDP)",
		value: "tdp",
	},
];

/* =========================
	 COMPUTED
========================= */

const latestVersion = computed(() => formStore.versions[0] ?? null);

const hasPublishedVersions = computed(() => formStore.versions.length > 0);

const isProgramTypeLocked = computed(() => hasPublishedVersions.value);

const validationErrors = computed(() => editorRef.value?.validationErrors ?? []);

const canPublish = computed(() => {
	return (
		!!offeringId.value &&
		!!definition.value &&
		!!editorRef.value &&
		!isInitializing.value &&
		!formStore.isLoading &&
		!formStore.isSaving &&
		!pageError.value &&
		validationErrors.value.length === 0 &&
		formStore.nextVersion <= 2147483647 &&
		definition.value.programType === programType.value &&
		(!latestVersion.value || latestVersion.value.programType === programType.value)
	);
});

/* =========================
	 HELPERS
========================= */

function cloneDefinition(value: FormDefinition): FormDefinition {
	return JSON.parse(JSON.stringify(value)) as FormDefinition;
}

function formatDate(value: string): string {
	const date = new Date(value);

	if (Number.isNaN(date.getTime())) {
		return "—";
	}

	return new Intl.DateTimeFormat("en-PH", {
		dateStyle: "medium",
		timeStyle: "short",
	}).format(date);
}

function getProgramName(type: ProgramType): string {
	return type === "tes" ? "Tertiary Education Subsidy (TES)" : "Tulong Dunong Program (TDP)";
}

/* =========================
	 INITIALIZE PAGE
========================= */

async function initializePage() {
	const token = ++loadRequest;
	const id = offeringId.value;

	isInitializing.value = true;
	pageError.value = null;
	definition.value = null;
	memoReference.value = "";
	showPublishModal.value = false;
	programType.value = "tes";

	try {
		if (!id) {
			pageError.value = "Invalid scholarship offering ID.";
			return;
		}

		const success = await formStore.fetchVersions(id);

		if (token !== loadRequest) return;

		if (!success) {
			pageError.value = formStore.error?.message || "Unable to load published application forms.";

			return;
		}

		const latest = formStore.versions[0];

		if (latest) {
			programType.value = latest.programType;
			definition.value = cloneDefinition(latest.definition);
		}

		const templates = await formStore.fetchTemplates();

		if (token !== loadRequest) return;

		if (!templates && !latest) {
			pageError.value = formStore.error?.message || "Unable to load starter templates.";

			return;
		}
	} finally {
		if (token === loadRequest) {
			isInitializing.value = false;
		}
	}
}

watch(offeringId, initializePage, {
	immediate: true,
});

/* =========================
	 LOAD STARTER TEMPLATE
========================= */

function loadTemplate() {
	if (formStore.isSaving || isInitializing.value) return;

	const template = formStore.templates?.[programType.value];

	if (!template) {
		toast.add({
			title: "Template Unavailable",
			description: "Unable to find the selected starter template.",
			color: "error",
		});

		return;
	}

	if (
		definition.value &&
		!window.confirm("Replace the current unpublished configuration with the starter template?")
	) {
		return;
	}

	definition.value = cloneDefinition(template);
	memoReference.value = "";

	toast.add({
		title: "Template Loaded",
		description: `${getProgramName(programType.value)} template is ready to configure.`,
		color: "success",
	});
}

/* =========================
	 COPY PUBLISHED VERSION
========================= */

function copyVersion(version: FormVersion) {
	if (formStore.isSaving || isInitializing.value) return;

	if (
		definition.value &&
		!window.confirm("Replace the current unpublished configuration with this published version?")
	) {
		return;
	}

	formStore.selectVersion(version.id);

	programType.value = version.programType;

	definition.value = cloneDefinition(version.definition);

	memoReference.value = "";

	toast.add({
		title: `Version ${version.version} Loaded`,
		description: "You can customize this copy and publish it as a new version.",
		color: "success",
	});
}

/* =========================
	 CONFIRM PUBLICATION
========================= */

function openPublishConfirmation() {
	if (!canPublish.value) {
		toast.add({
			title: "Unable to Publish",
			description: "Please load a template and resolve all validation errors.",
			color: "warning",
		});

		return;
	}

	showPublishModal.value = true;
}

/* =========================
	 PUBLISH APPLICATION FORM
========================= */

async function publishForm() {
	if (!canPublish.value || !definition.value) return;

	const id = offeringId.value;

	const payload: PublishFormPayload = {
		offeringId: id,
		version: formStore.nextVersion,
		memoReference: memoReference.value.trim() || null,
		definition: cloneDefinition(definition.value),
	};

	const result = await formStore.publish(payload);

	if (offeringId.value !== id) return;

	if (!result) {
		showPublishModal.value = false;

		toast.add({
			title: "Publication Failed",
			description: formStore.error?.message || "Unable to publish the application form.",
			color: "error",
		});

		return;
	}

	showPublishModal.value = false;

	definition.value = cloneDefinition(result.definition);

	programType.value = result.programType;

	memoReference.value = "";

	toast.add({
		title: "Application Form Published",
		description: `Version ${result.version} has been successfully published.`,
		color: "success",
	});

	// Prevent another publication if refreshing the
	// published version history failed.
	if (formStore.error) {
		pageError.value =
			"Form published successfully, but version history could not be refreshed. Please refresh this page.";
	}
}
</script>

<template>
	<div class="h-full min-w-0 space-y-5 overflow-y-auto bg-slate-50 p-3 sm:p-6 dark:bg-slate-950">
		<!-- PAGE HEADER -->
		<UCard>
			<div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
				<div class="flex items-start gap-3">
					<UDashboardSidebarCollapse />

					<div class="shrink-0 rounded-lg bg-emerald-600 p-3 text-white">
						<UIcon
							name="i-lucide-file-pen-line"
							class="size-6"
						/>
					</div>

					<div class="min-w-0">
						<h1 class="text-lg font-bold text-slate-900 sm:text-xl dark:text-white">
							Application Form Management
						</h1>

						<p class="mt-1 text-sm text-slate-500">
							Configure and publish scholarship application forms.
						</p>
					</div>
				</div>

				<div class="flex flex-wrap gap-2">
					<UButton
						label="Refresh"
						icon="i-lucide-refresh-cw"
						color="neutral"
						variant="outline"
						:loading="isInitializing"
						:disabled="formStore.isSaving"
						@click="initializePage"
					/>

					<UButton
						label="Back to Programs"
						icon="i-lucide-arrow-left"
						color="neutral"
						variant="outline"
						to="/admin/scholarship"
						:disabled="formStore.isSaving"
					/>
				</div>
			</div>
		</UCard>

		<!-- LOADING STATE -->
		<UCard v-if="isInitializing">
			<div class="space-y-4">
				<USkeleton class="h-6 w-48" />
				<USkeleton class="h-4 w-64 max-w-full" />
				<USkeleton class="h-32 w-full" />
				<USkeleton class="h-12 w-full" />
			</div>
		</UCard>

		<!-- INITIALIZATION ERROR -->
		<UAlert
			v-else-if="pageError"
			color="error"
			variant="soft"
			icon="i-lucide-circle-alert"
			title="Unable to Continue"
			:description="pageError"
		/>

		<template v-else>
			<!-- SUMMARY CARDS -->
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
				<UCard>
					<div class="flex items-center gap-3">
						<div class="rounded-lg bg-blue-100 p-3 text-blue-600 dark:bg-blue-950">
							<UIcon
								name="i-lucide-files"
								class="size-6"
							/>
						</div>

						<div>
							<p class="text-sm text-slate-500">Published Versions</p>

							<p class="text-2xl font-bold">
								{{ formStore.versions.length }}
							</p>
						</div>
					</div>
				</UCard>

				<UCard>
					<div class="flex items-center gap-3">
						<div class="rounded-lg bg-emerald-100 p-3 text-emerald-600 dark:bg-emerald-950">
							<UIcon
								name="i-lucide-file-check"
								class="size-6"
							/>
						</div>

						<div>
							<p class="text-sm text-slate-500">Latest Published Version</p>

							<p class="text-2xl font-bold">
								{{ latestVersion ? `V${latestVersion.version}` : "None" }}
							</p>
						</div>
					</div>
				</UCard>

				<UCard>
					<div class="flex items-center gap-3">
						<div class="rounded-lg bg-amber-100 p-3 text-amber-600 dark:bg-amber-950">
							<UIcon
								name="i-lucide-file-plus"
								class="size-6"
							/>
						</div>

						<div>
							<p class="text-sm text-slate-500">Next Version</p>

							<p class="text-2xl font-bold">V{{ formStore.nextVersion }}</p>
						</div>
					</div>
				</UCard>
			</div>

			<!-- FORM AVAILABILITY -->
			<UAlert
				v-if="!hasPublishedVersions"
				color="warning"
				variant="soft"
				icon="i-lucide-info"
				title="No Published Application Form"
				description="Students cannot apply for this offering until you publish its first application form."
			/>

			<UAlert
				v-else
				color="success"
				variant="soft"
				icon="i-lucide-check-circle"
				title="Application Form Published"
				:description="`Version ${latestVersion?.version} is the latest published form. Students can use it when this offering is active.`"
			/>

			<!-- FORM CONFIGURATION -->
			<UCard>
				<template #header>
					<div>
						<h2 class="font-semibold">Form Configuration</h2>

						<p class="text-sm text-slate-500">
							Select the scholarship type and configure a new form version.
						</p>
					</div>
				</template>

				<div class="space-y-5">
					<div class="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
						<p class="text-xs font-medium text-slate-500">Scholarship Offering ID</p>

						<p class="mt-1 break-all font-mono text-sm">
							{{ offeringId }}
						</p>
					</div>

					<div class="grid gap-4 md:grid-cols-2">
						<UFormField
							label="Scholarship Program Type"
							required
						>
							<USelect
								v-model="programType"
								:items="programOptions"
								:disabled="isProgramTypeLocked || formStore.isSaving"
								class="w-full"
								@update:model-value="definition = null"
							/>
						</UFormField>

						<UFormField label="Form Version">
							<UInput
								:model-value="String(formStore.nextVersion)"
								disabled
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Memo Reference"
							hint="Optional"
							class="md:col-span-2"
						>
							<UInput
								v-model="memoReference"
								placeholder="Enter memorandum reference"
								:disabled="formStore.isSaving"
								class="w-full"
							/>
						</UFormField>
					</div>

					<p
						v-if="isProgramTypeLocked"
						class="text-xs text-slate-500"
					>
						The program type cannot be changed after the first form version has been published.
					</p>

					<UButton
						label="Load Starter Template"
						icon="i-lucide-file-down"
						color="primary"
						variant="outline"
						:disabled="!formStore.templates || formStore.isSaving"
						@click="loadTemplate"
					/>
				</div>
			</UCard>

			<!-- PUBLISHED VERSION HISTORY -->
			<UCard>
				<template #header>
					<div>
						<h2 class="font-semibold">Published Version History</h2>

						<p class="text-sm text-slate-500">
							Published versions cannot be edited or deleted. Copy a version to create a new
							configuration.
						</p>
					</div>
				</template>

				<div
					v-if="!formStore.versions.length"
					class="rounded-lg border border-dashed border-slate-300 p-6 text-center dark:border-slate-700"
				>
					<UIcon
						name="i-lucide-file-clock"
						class="mb-2 size-9 text-slate-400"
					/>

					<p class="text-sm text-slate-500">No application form versions published yet.</p>
				</div>

				<div
					v-else
					class="space-y-3"
				>
					<div
						v-for="version in formStore.versions"
						:key="version.id"
						class="flex flex-col gap-3 rounded-lg border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700"
					>
						<div class="min-w-0 space-y-2">
							<div class="flex flex-wrap items-center gap-2">
								<h3 class="font-semibold">Version {{ version.version }}</h3>

								<UBadge
									v-if="version.id === latestVersion?.id"
									color="success"
									variant="soft"
								>
									Latest
								</UBadge>

								<UBadge
									color="neutral"
									variant="soft"
								>
									{{ version.programType.toUpperCase() }}
								</UBadge>
							</div>

							<p class="text-xs text-slate-500">
								Published:
								{{ formatDate(version.publishedAt) }}
							</p>

							<p class="text-xs text-slate-500">Fields: {{ version.definition.fields.length }}</p>

							<p
								v-if="version.memoReference"
								class="break-words text-xs text-slate-500"
							>
								Memo: {{ version.memoReference }}
							</p>
						</div>

						<UButton
							label="Copy to Editor"
							icon="i-lucide-copy"
							color="neutral"
							variant="outline"
							:disabled="formStore.isSaving"
							@click="copyVersion(version)"
						/>
					</div>
				</div>
			</UCard>

			<!-- APPLICATION FORM EDITOR -->
			<template v-if="definition">
				<UCard>
					<div class="flex flex-wrap items-center justify-between gap-3">
						<div>
							<h2 class="text-lg font-bold">Application Form Editor</h2>

							<p class="mt-1 text-sm text-slate-500">
								{{ getProgramName(programType) }}
							</p>
						</div>

						<UBadge
							color="warning"
							variant="soft"
						>
							Unpublished Configuration
						</UBadge>
					</div>
				</UCard>

				<ApplicationFormEditor
					ref="editorRef"
					v-model="definition"
					:disabled="formStore.isSaving"
				/>

				<!-- BACKEND VALIDATION ERRORS -->
				<UAlert
					v-if="formStore.error"
					color="error"
					variant="soft"
					icon="i-lucide-circle-alert"
					title="Application Form Error"
				>
					<template #description>
						<div class="space-y-2">
							<p>{{ formStore.error.message }}</p>

							<ul
								v-if="formStore.error.details.length"
								class="list-disc space-y-1 pl-4"
							>
								<li
									v-for="(detail, index) in formStore.error.details"
									:key="index"
								>
									{{ detail.field }}:
									{{ detail.message }}
								</li>
							</ul>
						</div>
					</template>
				</UAlert>

				<!-- PUBLISH ACTION -->
				<UCard>
					<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
						<div>
							<h3 class="font-semibold">Ready to Publish?</h3>

							<p class="mt-1 text-sm text-slate-500">
								Publishing creates a permanent form version. Review the configuration before
								continuing.
							</p>
						</div>

						<UButton
							:label="`Publish Version ${formStore.nextVersion}`"
							icon="i-lucide-upload-cloud"
							color="success"
							size="lg"
							:loading="formStore.isSaving"
							:disabled="!canPublish"
							@click="openPublishConfirmation"
						/>
					</div>
				</UCard>
			</template>

			<!-- NO TEMPLATE SELECTED -->
			<UCard v-else>
				<div class="py-10 text-center">
					<UIcon
						name="i-lucide-file-plus"
						class="mb-3 size-12 text-slate-400"
					/>

					<h3 class="font-semibold">Configure Your Application Form</h3>

					<p class="mx-auto mt-2 max-w-md text-sm text-slate-500">
						Select a scholarship program type and click Load Starter Template to begin configuring
						the application form.
					</p>
				</div>
			</UCard>
		</template>

		<!-- PUBLISH CONFIRMATION MODAL -->
		<UModal
			v-model:open="showPublishModal"
			title="Publish Application Form"
			:description="`Confirm publication of version ${formStore.nextVersion}.`"
			:dismissible="!formStore.isSaving"
		>
			<template #body>
				<div class="space-y-4">
					<UAlert
						color="warning"
						variant="soft"
						icon="i-lucide-alert-triangle"
						title="Publication Is Permanent"
						description="Once published, this version cannot be edited or deleted. Future changes must be published as a new version."
					/>

					<div class="space-y-3 rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800">
						<div class="flex justify-between gap-3">
							<span class="text-slate-500"> Program Type </span>

							<span class="font-semibold">
								{{ programType.toUpperCase() }}
							</span>
						</div>

						<div class="flex justify-between gap-3">
							<span class="text-slate-500"> Version </span>

							<span class="font-semibold">
								{{ formStore.nextVersion }}
							</span>
						</div>

						<div class="flex justify-between gap-3">
							<span class="text-slate-500"> Application Fields </span>

							<span class="font-semibold">
								{{ definition?.fields.length ?? 0 }}
							</span>
						</div>

						<div class="flex justify-between gap-3">
							<span class="text-slate-500"> Export Columns </span>

							<span class="font-semibold">
								{{ definition?.exportColumns.length ?? 0 }}
							</span>
						</div>
					</div>

					<p class="text-sm text-slate-500">
						New student applications will use the latest published version. Existing applications
						retain their original form version.
					</p>
				</div>
			</template>

			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<UButton
						label="Cancel"
						color="neutral"
						variant="outline"
						:disabled="formStore.isSaving"
						@click="showPublishModal = false"
					/>

					<UButton
						label="Confirm Publish"
						icon="i-lucide-check"
						color="success"
						:loading="formStore.isSaving"
						:disabled="!canPublish"
						@click="publishForm"
					/>
				</div>
			</template>
		</UModal>

		<div class="h-4" />
	</div>
</template>
