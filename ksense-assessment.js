const API_KEY = "ak_805ba2b940443854efbec457c9b0738d44f86bbcf98bb805";
const BASE_URL = "https://assessment.ksensetech.com/api";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchAllPatients() {
  const allPatients = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const response = await fetch(`${BASE_URL}/patients?page=${page}&limit=5`, {
      headers: { "x-api-key": API_KEY },
    });

    if (response.status === 429) {
      await sleep(1000);
      continue;
    }

    if (response.status >= 500) {
      await sleep(1000);
      continue;
    }

    const data = await response.json();
    if (data.data?.length) {
      allPatients.push(...data.data);
      hasMore = data.pagination?.hasNext || false;
      page++;
      await sleep(200);
    } else {
      hasMore = false;
    }
  }

  return allPatients;
}

function calculateBPRisk(bp) {
  if (!bp) return 0;
  const parts = bp.split("/");
  if (parts.length !== 2) return 0;

  const systolic = parseInt(parts[0]);
  const diastolic = parseInt(parts[1]);
  if (isNaN(systolic) || isNaN(diastolic)) return 0;

  if (systolic >= 140 || diastolic >= 90) return 4;
  if (systolic >= 130 || diastolic >= 80) return 3;
  if (systolic >= 120 && systolic <= 129 && diastolic < 80) return 2;
  if (systolic < 120 && diastolic < 80) return 1;
  return 0;
}

function calculateTempRisk(temp) {
  const t = parseFloat(temp);
  if (isNaN(t)) return 0;
  if (t >= 101.0) return 2;
  if (t >= 99.6) return 1;
  return 0;
}

function calculateAgeRisk(age) {
  const a = parseInt(age);
  if (isNaN(a)) return 0;
  if (a > 65) return 2;
  return 1;
}

function hasDataQualityIssues(patient) {
  const bp = patient.blood_pressure?.split("/");
  if (!bp || bp.length !== 2 || isNaN(parseInt(bp[0])) || isNaN(parseInt(bp[1]))) return true;
  if (isNaN(parseFloat(patient.temperature))) return true;
  if (isNaN(parseInt(patient.age))) return true;
  return false;
}

function processPatients(patients) {
  const highRiskPatients = [];
  const feverPatients = [];
  const dataQualityIssues = [];

  patients.forEach((patient) => {
    const id = patient.patient_id;

    if (hasDataQualityIssues(patient)) {
      dataQualityIssues.push(id);
    }

    const totalRisk = calculateBPRisk(patient.blood_pressure) + 
                     calculateTempRisk(patient.temperature) + 
                     calculateAgeRisk(patient.age);

    if (totalRisk >= 4) highRiskPatients.push(id);

    const temp = parseFloat(patient.temperature);
    if (!isNaN(temp) && temp >= 99.6) feverPatients.push(id);
  });

  return {
    high_risk_patients: highRiskPatients.sort(),
    fever_patients: feverPatients.sort(),
    data_quality_issues: dataQualityIssues.sort(),
  };
}

async function submitAssessment(results) {
  const response = await fetch(`${BASE_URL}/submit-assessment`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": API_KEY,
    },
    body: JSON.stringify(results),
  });

  return await response.json();
}

async function main() {
  const patients = await fetchAllPatients();
  console.log(`Fetched ${patients.length} patients`);

  const results = processPatients(patients);
  console.log("High Risk:", results.high_risk_patients.length);
  console.log("Fever:", results.fever_patients.length);
  console.log("Data Quality Issues:", results.data_quality_issues.length);

  const submission = await submitAssessment(results);
  console.log(`Score: ${submission.results.score}/100`);
  console.log(`Status: ${submission.results.status}`);
}

main();