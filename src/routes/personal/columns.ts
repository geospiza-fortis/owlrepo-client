const uploadColumns = [
  {
    title: "Date",
    field: "timestamp",
    formatter: "datetime",
    formatterParams: {
      outputFormat: "YYYY-MM-DD HH:mm",
    },
  },
  {
    title: "Task ID",
    field: "task_id",
    formatter: "link",
    formatterParams: {
      urlField: "task_id",
      urlPrefix: "/listing/",
    },
  },
];

const curationColumns = [
  ...uploadColumns,
  {
    title: "Screenshot ID",
    field: "screenshot_sha1",
  },
];

export { uploadColumns, curationColumns };
