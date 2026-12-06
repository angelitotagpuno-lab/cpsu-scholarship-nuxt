<script setup lang="ts">
import { computed } from "vue";
import type { ScholarshipTracking } from "~/types/scholarship-tracking";

const props = defineProps<{
	record: ScholarshipTracking;
}>();

const emit = defineEmits<{
	close: [boolean];
}>();

function formatDate(value: string | null) {
	if (!value) return "Not recorded";

	const [year, month, day] = value.split("-").map(Number);

	if (!year || !month || !day) return value;

	return new Intl.DateTimeFormat("en-PH", {
		month: "long",
		day: "numeric",
		year: "numeric",
	}).format(new Date(year, month - 1, day));
}

const administrativeCost = computed(() => {
	if (props.record.administrativeCost === null) {
		return "Not recorded";
	}

	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
	}).format(Number(props.record.administrativeCost));
});

const details = computed(() => [
	{
		label: "Scholar Grant",
		value: props.record.scholarGrant || "Not available",
	},
	{
		label: "Batch Number",
		value: props.record.batchNumber,
	},
	{
		label: "Type",
		value: props.record.type || "Not specified",
	},
	{
		label: "Semester",
		value: props.record.semester === 1 ? "1st Semester" : "2nd Semester",
	},
	{
		label: "Academic Year",
		value: props.record.academicYear,
	},
	{
		label: "Administrative Cost",
		value: administrativeCost.value,
	},
]);

const statuses = computed(() => [
	{
		label: "Billing",
		status: props.record.billingStatus,
		date: props.record.dateBilled,
	},
	{
		label: "Payroll",
		status: props.record.payrollStatus,
		date: props.record.datePayrolled,
	},
	{
		label: "Stipend Release",
		status: props.record.stipendReleaseStatus,
		date: props.record.dateReleased,
	},
	{
		label: "Liquidation",
		status: props.record.liquidationStatus,
		date: props.record.dateLiquidated,
	},
]);
</script>

<template>
	<UModal
		title="Scholarship Batch Details"
		:description="`Batch ${record.batchNumber}`"
		:ui="{ content: 'sm:max-w-2xl' }"
	>
		<template #body>
			<div class="space-y-5">
				<UBadge
					:color="record.isArchived ? 'warning' : 'success'"
					variant="subtle"
				>
					{{ record.isArchived ? "Archived" : "Active Record" }}
				</UBadge>

				<!-- BATCH INFORMATION -->
				<div class="grid grid-cols-2 gap-4">
					<div
						v-for="detail in details"
						:key="detail.label"
					>
						<p class="text-sm text-muted">
							{{ detail.label }}
						</p>

						<p class="mt-1 font-medium">
							{{ detail.value }}
						</p>
					</div>
				</div>

				<USeparator label="Operational Status" />

				<!-- STATUS DETAILS -->
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<div
						v-for="item in statuses"
						:key="item.label"
						class="space-y-2 rounded-lg border border-default p-4"
					>
						<p class="font-medium">
							{{ item.label }}
						</p>

						<UBadge
							:color="item.status ? 'success' : 'neutral'"
							variant="subtle"
						>
							{{ item.status ? "Completed" : "Pending" }}
						</UBadge>

						<p class="text-sm text-muted">
							{{ formatDate(item.date) }}
						</p>
					</div>
				</div>

				<USeparator label="PR Monitoring" />

				<div class="grid grid-cols-2 gap-4">
					<div>
						<p class="text-sm text-muted">PR Date</p>

						<p>{{ formatDate(record.prDate) }}</p>
					</div>

					<div>
						<p class="text-sm text-muted">PR Status</p>

						<UBadge
							:color="record.prArrived ? 'success' : 'neutral'"
							variant="subtle"
						>
							{{ record.prArrived ? "Arrived" : "Pending" }}
						</UBadge>
					</div>
				</div>

				<USeparator label="Record Information" />

				<div class="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
					<div>
						<p class="text-muted">Created At</p>

						<p>
							{{ new Date(record.createdAt).toLocaleString() }}
						</p>
					</div>

					<div>
						<p class="text-muted">Last Updated</p>

						<p>
							{{ new Date(record.updatedAt).toLocaleString() }}
						</p>
					</div>
				</div>

				<div class="flex justify-end">
					<UButton
						label="Close"
						color="neutral"
						variant="outline"
						@click="emit('close', false)"
					/>
				</div>
			</div>
		</template>
	</UModal>
</template>
