<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import type { ScholarshipOffering } from "~/types/scholarship-offering";
import { reactive, ref, computed, watch } from "vue";
import z from "zod";

const store = useScholarshipOfferingStore();
const toast = useToast();

const props = defineProps<{
	data: ScholarshipOffering;
}>();

const emit = defineEmits<{ close: [boolean] }>();

const errorMessage = ref("");

const isArchived = computed(() => props.data.isArchived);

const offeringStatus = computed(() => {
	if (props.data.isArchived) return "Archived";
	return props.data.isActive ? "Open" : "Closed";
});

const moneySchema = z.coerce.number<number>().min(0, "Amount cannot be negative");

const schema = z.object({
	schoolYear: z.string().trim().min(1, "School year is required").max(20),
	totalBudget: moneySchema,
	amountPerSemester: moneySchema,
	pwdAdditional: moneySchema,
});

type Schema = z.output<typeof schema>;

const state = reactive({
	schoolYear: "",
	totalBudget: 0,
	amountPerSemester: 0,
	pwdAdditional: 0,
});

watch(
	() => props.data,
	(value) => {
		if (!value) return;

		state.schoolYear = value.schoolYear ?? "";
		state.totalBudget = Number(value.totalBudget ?? 0);
		state.amountPerSemester = Number(value.amountPerSemester ?? 0);
		state.pwdAdditional = Number(value.pwdAdditional ?? 0);
	},
	{ immediate: true },
);

async function onSubmit(event: FormSubmitEvent<Schema>) {
	if (!props.data.id || store.isLoading || isArchived.value) {
		return;
	}

	errorMessage.value = "";

	const payload = {
		schoolYear: event.data.schoolYear,
		totalBudget: event.data.totalBudget.toFixed(2),
		amountPerSemester: event.data.amountPerSemester.toFixed(2),
		pwdAdditional: event.data.pwdAdditional.toFixed(2),
	};

	const success = await store.editOffering(props.data.id, payload);

	if (!success) {
		errorMessage.value = store.errorMessage || "Failed to update offering";

		return;
	}

	toast.add({
		title: "Success",
		description: "Offering updated successfully.",
		color: "success",
	});

	emit("close", true);
}
</script>

<template>
	<UModal title="Edit Offering">
		<template #body>
			<div class="space-y-6">
				<div
					class="rounded-lg bg-blue-50 p-4 ring-1 ring-blue-100 dark:bg-blue-950/30 dark:ring-blue-900"
				>
					<div class="flex items-start gap-3">
						<div class="rounded-md bg-blue-600 p-2 text-white">
							<UIcon
								name="i-lucide-pencil"
								class="size-5"
							/>
						</div>

						<div>
							<h3 class="text-base font-semibold">Update Offering</h3>

							<p class="text-sm text-slate-500">Modify scholarship offering details.</p>

							<UBadge
								class="mt-2"
								:color="isArchived ? 'neutral' : data.isActive ? 'success' : 'warning'"
								variant="soft"
							>
								{{ offeringStatus }}
							</UBadge>
						</div>
					</div>
				</div>

				<UAlert
					v-if="errorMessage"
					icon="i-lucide-circle-alert"
					color="error"
					variant="soft"
					title="Update failed"
					:description="errorMessage"
				/>

				<UAlert
					v-if="isArchived"
					color="neutral"
					variant="soft"
					icon="i-lucide-archive"
					title="Archived Offering"
					description="Archived offerings are read-only."
				/>

				<UForm
					:schema="schema"
					:state="state"
					class="space-y-5"
					@submit="onSubmit"
				>
					<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<UFormField
							label="School Year"
							name="schoolYear"
						>
							<UInput
								v-model="state.schoolYear"
								placeholder="e.g. 2026 - 2027"
								icon="i-lucide-calendar"
								class="w-full"
								size="lg"
								:disabled="isArchived || store.isLoading"
							/>
						</UFormField>

						<UFormField
							label="Total Budget"
							name="totalBudget"
						>
							<UInput
								v-model.number="state.totalBudget"
								type="number"
								min="0"
								step="0.01"
								icon="i-lucide-wallet"
								class="w-full"
								size="lg"
								:disabled="isArchived || store.isLoading"
							/>
						</UFormField>

						<UFormField
							label="Amount Per Semester"
							name="amountPerSemester"
						>
							<UInput
								v-model.number="state.amountPerSemester"
								type="number"
								min="0"
								step="0.01"
								icon="i-lucide-banknote"
								class="w-full"
								size="lg"
								:disabled="isArchived || store.isLoading"
							/>
						</UFormField>

						<UFormField
							label="PWD Additional"
							name="pwdAdditional"
						>
							<UInput
								v-model.number="state.pwdAdditional"
								type="number"
								min="0"
								step="0.01"
								icon="i-lucide-wallet"
								class="w-full"
								size="lg"
								:disabled="isArchived || store.isLoading"
							/>
						</UFormField>
					</div>

					<UAlert
						v-if="!isArchived"
						color="info"
						variant="soft"
						icon="i-lucide-info"
						title="Offering Status"
						description="Use the Close or Archive action in the offerings table to change the application status."
					/>

					<div class="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
						<UButton
							type="button"
							variant="soft"
							color="neutral"
							:disabled="store.isLoading"
							@click="emit('close', false)"
						>
							{{ isArchived ? "Close" : "Cancel" }}
						</UButton>

						<UButton
							v-if="!isArchived"
							type="submit"
							color="primary"
							:loading="store.isLoading"
							:disabled="store.isLoading"
						>
							Update Offering
						</UButton>
					</div>
				</UForm>
			</div>
		</template>
	</UModal>
</template>
