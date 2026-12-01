<script setup lang="ts">
import { reactive, ref, computed } from "vue";
import type { FormSubmitEvent } from "@nuxt/ui";
import { z } from "zod";

import { useStudentAllowlistStore } from "~/stores/student-allowlist.store";
import { normalizeStudentRoster } from "~/utils/student-roster-import";

import type { StudentAllowlistImportResponse } from "~/types/student-allowlist";

const emit = defineEmits<{ close: [boolean] }>();

const store = useStudentAllowlistStore();
const toast = useToast();

const result = ref<StudentAllowlistImportResponse | null>(null);

const isProcessing = ref(false);
const localError = ref<string | null>(null);

const isBusy = computed(() => isProcessing.value || store.isImporting);

const schema = z.object({
	file: z
		.custom<File>((value) => value instanceof File, "File is required")
		.refine(
			(file) => file instanceof File && /\.(csv|xls|xlsx)$/i.test(file.name),
			"Only CSV, XLS, or XLSX files are allowed",
		),
});

type Schema = z.output<typeof schema>;

const state = reactive<{
	file: File | null;
}>({
	file: null,
});

function handleFileChange(event: Event) {
	const target = event.target as HTMLInputElement;

	state.file = target.files?.[0] ?? null;

	result.value = null;
	localError.value = null;
	store.errorMessage = null;
}

async function onSubmit(event: FormSubmitEvent<Schema>) {
	if (isBusy.value) return;

	localError.value = null;
	store.errorMessage = null;
	result.value = null;
	isProcessing.value = true;

	try {
		// STEP 1: Read and normalize the selected file.
		const normalizedFile = await normalizeStudentRoster(event.data.file);

		// STEP 2: Upload the normalized CSV.
		const response = await store.importRoster(normalizedFile);

		if (!response) {
			toast.add({
				title: "Import failed",
				description: store.errorMessage || "Unable to import roster.",
				color: "error",
			});

			return;
		}

		// STEP 3: Display backend import results.
		result.value = response;

		toast.add({
			title: "Import completed",
			description:
				`${response.inserted} records inserted, ` +
				`${response.skipped} skipped, ` +
				`${response.invalid} invalid.`,
			color: response.invalid > 0 ? "warning" : "success",
		});

		// Keep the modal open so results can be reviewed.
	} catch (error) {
		localError.value =
			error instanceof Error ? error.message : "Unable to process the selected file.";

		console.error("Roster processing failed:", error);

		toast.add({
			title: "File processing failed",
			description: localError.value,
			color: "error",
		});
	} finally {
		isProcessing.value = false;
	}
}

function closeModal() {
	emit("close", result.value !== null);
}
</script>

<template>
	<UModal title="Import Student ID Roster">
		<template #body>
			<div class="space-y-6">
				<!-- HEADER -->
				<div
					class="rounded-lg bg-emerald-50 p-4 ring-1 ring-emerald-100 dark:bg-emerald-950/30 dark:ring-emerald-900"
				>
					<div class="flex items-start gap-3">
						<div class="rounded-md bg-emerald-600 p-2 text-white">
							<UIcon
								name="i-lucide-upload"
								class="size-5"
							/>
						</div>

						<div>
							<h3 class="text-base font-semibold text-slate-900 dark:text-white">
								Import roster file
							</h3>

							<p class="text-sm text-slate-500 dark:text-slate-400">
								Upload CSV, XLS, or XLSX files. Student information will be automatically extracted
								and formatted before importing.
							</p>
						</div>
					</div>
				</div>

				<!-- FORM -->
				<UForm
					:schema="schema"
					:state="state"
					class="space-y-5"
					@submit="onSubmit"
				>
					<UFormField
						label="File Upload"
						name="file"
						required
					>
						<input
							type="file"
							accept=".csv,.xls,.xlsx"
							class="block w-full rounded border p-2 dark:border-slate-700"
							:disabled="isBusy"
							@change="handleFileChange"
						/>

						<div class="mt-3 space-y-2 text-xs text-slate-500 dark:text-slate-400">
							<p class="font-medium">Supported column formats:</p>

							<p>
								<b>Standard:</b>
								Student ID No., Name
							</p>

							<p>
								<b>TES / School Roster:</b>
								Student ID, Given Name, Ext. Name, Last Name, Middle Name
							</p>

							<p>Other spreadsheet columns will be ignored automatically.</p>
						</div>
					</UFormField>

					<!-- SELECTED FILE -->
					<div
						v-if="state.file"
						class="flex items-center gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
					>
						<UIcon
							name="i-lucide-file-spreadsheet"
							class="size-8 shrink-0 text-emerald-600"
						/>

						<div class="min-w-0 flex-1">
							<p class="truncate text-sm font-medium">
								{{ state.file.name }}
							</p>

							<p class="text-xs text-slate-500">
								{{ (state.file.size / 1024).toFixed(2) }}
								KB
							</p>
						</div>

						<UBadge
							color="success"
							variant="soft"
						>
							Ready
						</UBadge>
					</div>

					<!-- PROCESSING -->
					<div
						v-if="isBusy"
						class="space-y-2 rounded-lg bg-slate-50 p-4 dark:bg-slate-900"
					>
						<div class="flex items-center gap-2">
							<UIcon
								name="i-lucide-loader-circle"
								class="size-4 animate-spin text-emerald-600"
							/>

							<p class="text-sm font-medium">
								{{
									store.isImporting ? "Importing student records..." : "Processing spreadsheet..."
								}}
							</p>
						</div>

						<UProgress
							color="success"
							animation="carousel"
						/>
					</div>

					<!-- ERROR -->
					<UAlert
						v-if="localError || store.errorMessage"
						color="error"
						variant="soft"
						title="Import failed"
						:description="localError || store.errorMessage || ''"
					/>

					<!-- IMPORT RESULT -->
					<div
						v-if="result"
						class="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800"
					>
						<h3 class="font-semibold">Import Results</h3>

						<div class="grid grid-cols-2 gap-3">
							<div class="rounded-lg bg-slate-100 p-3 dark:bg-slate-800">
								<p class="text-xs text-slate-500">Total Rows</p>

								<p class="text-xl font-bold">
									{{ result.totalRows }}
								</p>
							</div>

							<div class="rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/30">
								<p class="text-xs text-emerald-600">Inserted</p>

								<p class="text-xl font-bold text-emerald-600">
									{{ result.inserted }}
								</p>
							</div>

							<div class="rounded-lg bg-amber-50 p-3 dark:bg-amber-950/30">
								<p class="text-xs text-amber-600">Skipped</p>

								<p class="text-xl font-bold text-amber-600">
									{{ result.skipped }}
								</p>
							</div>

							<div class="rounded-lg bg-red-50 p-3 dark:bg-red-950/30">
								<p class="text-xs text-red-600">Invalid</p>

								<p class="text-xl font-bold text-red-600">
									{{ result.invalid }}
								</p>
							</div>
						</div>

						<div
							v-if="result.errors?.length"
							class="max-h-40 space-y-1 overflow-y-auto"
						>
							<p class="text-sm font-medium text-red-600">Row Errors</p>

							<p
								v-for="error in result.errors"
								:key="`${error.row}-${error.message}`"
								class="text-xs text-red-500"
							>
								Row {{ error.row }}:
								{{ error.message }}
							</p>
						</div>
					</div>

					<!-- ACTIONS -->
					<div class="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
						<UButton
							type="button"
							color="neutral"
							variant="outline"
							:disabled="isBusy"
							@click="closeModal"
						>
							{{ result ? "Done" : "Close" }}
						</UButton>

						<UButton
							v-if="!result"
							type="submit"
							color="primary"
							icon="i-lucide-upload"
							:loading="isBusy"
							:disabled="!state.file || isBusy"
							class="bg-emerald-600 hover:bg-emerald-700"
						>
							{{ isBusy ? "Importing..." : "Import" }}
						</UButton>
					</div>
				</UForm>
			</div>
		</template>
	</UModal>
</template>
