<script setup lang="ts">
import { h, computed, resolveComponent } from "vue";
import type { TableColumn } from "@nuxt/ui";
import type { ScholarshipTracking } from "~/types/scholarship-tracking";

const props = defineProps<{
	data: ScholarshipTracking[];
	loading?: boolean;
	isAdmin?: boolean;
}>();

const emit = defineEmits<{
	view: [record: ScholarshipTracking];
	edit: [record: ScholarshipTracking];
	archive: [record: ScholarshipTracking];
}>();

const UBadge = resolveComponent("UBadge");
const UButton = resolveComponent("UButton");
const UDropdownMenu = resolveComponent("UDropdownMenu");

function formatDate(value: string | null) {
	if (!value) return "—";

	const [year, month, day] = value.split("-").map(Number);

	if (!year || !month || !day) return value;

	return new Intl.DateTimeFormat("en-PH", {
		month: "short",
		day: "numeric",
		year: "numeric",
	}).format(new Date(year, month - 1, day));
}

function formatMoney(value: string | null) {
	if (value === null) return "—";

	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
	}).format(Number(value));
}

function statusBadge(value: boolean) {
	return h(
		UBadge,
		{
			color: value ? "success" : "neutral",
			variant: "subtle",
			icon: value ? "i-lucide-check-circle" : "i-lucide-clock",
		},
		() => (value ? "Completed" : "Pending"),
	);
}

function getActions(record: ScholarshipTracking) {
	const items = [
		{
			label: "View details",
			icon: "i-lucide-eye",
			onSelect: () => emit("view", record),
		},
	];

	if (!record.isArchived) {
		items.push({
			label: "Edit batch",
			icon: "i-lucide-pencil",
			onSelect: () => emit("edit", record),
		});

		if (props.isAdmin) {
			items.push({
				label: "Archive batch",
				icon: "i-lucide-archive",
				onSelect: () => emit("archive", record),
			});
		}
	}

	return [items];
}

const columns = computed<TableColumn<ScholarshipTracking>[]>(() => [
	{
		accessorKey: "scholarGrant",
		header: "Scholar Grant",
		cell: ({ row }) =>
			h(
				UBadge,
				{
					color: row.original.scholarGrant === "TES" ? "primary" : "info",
					variant: "subtle",
				},
				() => row.original.scholarGrant || "—",
			),
	},
	{
		accessorKey: "batchNumber",
		header: "Batch No.",
		cell: ({ row }) => h("span", { class: "font-semibold" }, row.original.batchNumber),
	},
	{
		accessorKey: "type",
		header: "Type",
		cell: ({ row }) => row.original.type || "—",
	},
	{
		accessorKey: "semester",
		header: "Semester",
		cell: ({ row }) => (row.original.semester === 1 ? "1st Semester" : "2nd Semester"),
	},
	{
		accessorKey: "academicYear",
		header: "Academic Year",
	},
	{
		accessorKey: "billingStatus",
		header: "Billing",
		cell: ({ row }) => statusBadge(row.original.billingStatus),
	},
	{
		accessorKey: "dateBilled",
		header: "Date Billed",
		cell: ({ row }) => formatDate(row.original.dateBilled),
	},
	{
		accessorKey: "payrollStatus",
		header: "Payroll",
		cell: ({ row }) => statusBadge(row.original.payrollStatus),
	},
	{
		accessorKey: "datePayrolled",
		header: "Date Payrolled",
		cell: ({ row }) => formatDate(row.original.datePayrolled),
	},
	{
		accessorKey: "stipendReleaseStatus",
		header: "Stipend Release",
		cell: ({ row }) => statusBadge(row.original.stipendReleaseStatus),
	},
	{
		accessorKey: "dateReleased",
		header: "Date Released",
		cell: ({ row }) => formatDate(row.original.dateReleased),
	},
	{
		accessorKey: "administrativeCost",
		header: "Administrative Cost",
		cell: ({ row }) => formatMoney(row.original.administrativeCost),
	},
	{
		accessorKey: "prDate",
		header: "PR Date",
		cell: ({ row }) => formatDate(row.original.prDate),
	},
	{
		accessorKey: "prArrived",
		header: "PR Arrived",
		cell: ({ row }) =>
			h(
				UBadge,
				{
					color: row.original.prArrived ? "success" : "neutral",
					variant: "subtle",
				},
				() => (row.original.prArrived ? "Arrived" : "Pending"),
			),
	},
	{
		accessorKey: "liquidationStatus",
		header: "Liquidation",
		cell: ({ row }) => statusBadge(row.original.liquidationStatus),
	},
	{
		accessorKey: "dateLiquidated",
		header: "Date Liquidated",
		cell: ({ row }) => formatDate(row.original.dateLiquidated),
	},
	{
		id: "actions",
		header: "Actions",
		cell: ({ row }) =>
			h(
				UDropdownMenu,
				{
					items: getActions(row.original),
					content: { align: "end" },
				},
				{
					default: () =>
						h(UButton, {
							icon: "i-lucide-ellipsis-vertical",
							color: "neutral",
							variant: "ghost",
							"aria-label": "Batch actions",
						}),
				},
			),
	},
]);
</script>

<template>
	<div class="w-full min-w-0 overflow-x-auto">
		<UTable
			:data="data"
			:columns="columns"
			:loading="loading"
			empty="No scholarship tracking records found."
			:ui="{
				root: 'relative overflow-auto',
				base: 'min-w-full',
				th: 'whitespace-nowrap',
				td: 'whitespace-nowrap',
			}"
		/>
	</div>
</template>
