export const categories = {
  pothole: "Pothole",
  garbage: "Garbage",
  streetlight: "Streetlight",
  water_leak: "Water leak",
};
export const statuses = {
  submitted: "Submitted",
  assigned: "Assigned",
  in_progress: "In progress",
  resolved: "Resolved",
  withdrawn: "Withdrawn",
};
export const officers = [
  { id: "o1", name: "Aditi Rao", displayName: "Aditi Rao", role: "officer" },
  { id: "o2", name: "Ravi Shah", displayName: "Ravi Shah", role: "officer" },
];
export const personas = [
  { id: "r1", name: "Meera Patel", role: "resident" },
  ...officers,
];
