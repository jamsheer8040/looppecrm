const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const calculateLeadScore = (lead) => {
  let score = 0;
  if (lead.company) score += 20;
  if (lead.phone) score += 10;
  if (lead.email) score += 10;

  const techFinance = ["TECH", "TECHNOLOGY", "FINANCE", "FINANCIAL"];
  const healthcare = ["HEALTHCARE", "MEDICAL"];
  
  if (lead.industry) {
    const ind = lead.industry.toUpperCase();
    if (techFinance.some(keyword => ind.includes(keyword))) score += 20;
    else if (healthcare.some(keyword => ind.includes(keyword))) score += 10;
    else score += 5;
  }

  if (lead.notes) {
    const budgetKeywords = ["budget", "pricing", "cost", "investment", "value", "urgent", "buy"];
    if (budgetKeywords.some(kw => lead.notes.toLowerCase().includes(kw))) {
      score += 20;
    }
  }

  if (lead.country) {
    const country = lead.country.toUpperCase();
    if (["UAE", "KSA", "SAUDI ARABIA", "UNITED ARAB EMIRATES"].includes(country)) score += 20;
    else if (["INDIA", "IN"].includes(country)) score += 10;
  }

  return Math.min(score, 100);
};

async function run() {
  const leads = await prisma.lead.findMany({ where: { firstName: "Alice" } });
  if (leads.length > 0) {
    const alice = leads[0];
    const updateData = {
      phone: "+1234567890",
      email: "alice@techco.com",
      industry: "Technology",
      country: "UAE",
      notes: "They have a massive budget and need urgent deployment."
    };
    
    const merged = { ...alice, ...updateData };
    const newScore = calculateLeadScore(merged);
    
    await prisma.lead.update({
      where: { id: alice.id },
      data: { ...updateData, score: newScore }
    });
    console.log("Successfully updated Alice. New Score: " + newScore + "%");
  } else {
    console.log("Alice not found");
  }
}
run().catch(console.error).finally(() => prisma.$disconnect());
