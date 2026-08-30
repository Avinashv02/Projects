// State management
let transactions = [];
let totalSpent = 0;
let totalCredit = 0;
let NetBalance = 0;

// Regular Expressions for parsing Indian banking SMS formats
// Matches: Rs. 500, INR 1200.50, Rs 50.00
const amountRegex = /(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i; 
const debitRegex = /(debited|spent|deducted|withdrawn)/i;
const creditRegex = /(credited|deposited|added|received)/i;

/**
 * Core function that would act as the listener/receiver 
 * from your Native Wrapper (Cordova/Capacitor API)
 */
function processIncomingSMS(smsBody, sender) {
    // 1. Ignore personal messages (Banks usually have 6-8 letter alphanumeric sender IDs like 'AD-HDFCBNK')
    if (sender && sender.length > 9) return; 

    // 2. Determine Transaction Type
    let type = null;
    if (debitRegex.test(smsBody)) type = 'debit';
    else if (creditRegex.test(smsBody)) type = 'credit';
    
    if (!type) return; // Not a transaction SMS

    // 3. Extract Amount
    const amountMatch = smsBody.match(amountRegex);
    if (amountMatch && amountMatch[1]) {
        // Remove commas and parse to float
        const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
        
        const newTx = {
            id: Date.now(),
            amount: amount,
            type: type,
            date: new Date(),
            rawText: smsBody
        };
        
        saveTransaction(newTx);
        updateUI();
    }
}

function saveTransaction(tx) {
    transactions.unshift(tx); // Add to beginning of array
    if (tx.type === 'debit') {
        totalSpent += tx.amount;
        NetBalance -= tx.amount;
    }
    if (tx.type === 'credit') {
        totalCredit += tx.amount; // Assuming credits reduce the total spent
        NetBalance += tx.amount;
    }
    // In a real app, you would save this to localStorage or a backend DB here
}

function updateUI() {
     // 1. Toggle PDF Button Visibility
    const pdfBtn = document.getElementById('pdf-btn');
    if (transactions.length > 0) {
        pdfBtn.style.display = 'block';
    } else {
        pdfBtn.style.display = 'none';
    }

    // Update Total
    document.getElementById('total-spent').innerText = `₹${totalSpent.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

    // Update List
    const container = document.getElementById('tx-container');
    container.innerHTML = ''; // Clear current list

    if (transactions.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:#6B7280;">No transactions yet.</p>';
        return;
    }

    transactions.forEach(tx => {
        const sign = tx.type === 'debit' ? '-' : '+';
        const cssClass = tx.type === 'debit' ? 'debit' : 'credit';
        const formattedAmount = `${sign}₹${tx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
        const timeString = tx.date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const txElement = document.createElement('div');
        txElement.className = 'tx-item';
        txElement.innerHTML = `
            <div class="tx-details">
                <strong>${tx.type === 'debit' ? 'Money Sent/Spent' : 'Money Received'}</strong>
                <span>${timeString} • Auto-tracked via SMS</span>
            </div>
            <div class="tx-amount ${cssClass}">
                ${formattedAmount}
            </div>
        `;
        container.appendChild(txElement);
    });
}

// Helper function to test the UI directly in the browser
function simulateSMS() {
    const smsText = document.getElementById('mock-sms').value;
    if(smsText.trim() === '') return;
    processIncomingSMS(smsText, 'BX-ICICIB'); // Mock sender ID
    document.getElementById('mock-sms').value = ''; // clear input
}

function downloadPDF() {
    // 1. Initialize jsPDF
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    // 2. Add Header / Title
    doc.setFontSize(22);
    doc.setTextColor(79, 70, 229); // Primary color
    doc.text(`Daily Transaction Report (${new Date().toLocaleDateString()})`, 14, 20);
    
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 14, 28);

    // 3. Add Summary Section
    doc.setFontSize(14);
    doc.setTextColor(0);
    doc.text(`Total Spent: Rs. ${totalSpent.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 14, 40);
    doc.text(`Total Credits: Rs. ${totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 14, 50);
    const balanceLabel = NetBalance >= 0 ? 'Net Inflow' : 'Net Outflow';
    const displayAmount = Math.abs(NetBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 });

    doc.text(`${balanceLabel}: Rs. ${displayAmount}`, 14, 60);

    // 4. Prepare Table Data
    const tableColumn = ["Date & Time", "Type", "Details", "Amount"];
    const tableRows = [];

    transactions.forEach(tx => {
        const sign = tx.type === 'debit' ? '-' : '+';
        const formattedAmount = `${sign} Rs. ${tx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
        
        const rowData = [
            tx.date.toLocaleString(), 
            tx.type.toUpperCase(),
            "Auto-tracked via SMS",
            formattedAmount
        ];
        tableRows.push(rowData);
    });

    // 5. Generate Table using AutoTable plugin
    doc.autoTable({
        head: [tableColumn],
        body: tableRows,
        startY: 70,
        theme: 'striped',
        headStyles: { fillColor: [79, 70, 229] }, // Primary color background
        styles: { fontSize: 10, cellPadding: 4 },
        columnStyles: {
            3: { halign: 'right', fontStyle: 'bold' } // Align amount to the right
        },
        didParseCell: function (data) {
            // Color code the amounts: Red for debits, Green for credits
            if (data.section === 'body' && data.column.index === 3) {
                if (data.row.raw[1] === 'DEBIT') {
                    data.cell.styles.textColor = [239, 68, 68]; // Red
                } else {
                    data.cell.styles.textColor = [16, 185, 129]; // Green
                }
            }
        }
    });

    // 6. Save the PDF
    doc.save("Transaction_Report.pdf");
}

// 1. Get the current date
    const date = new Date();
    
    // 2. Format the date (e.g., "August 30, 2026")
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    const formattedDate = date.toLocaleDateString(undefined, options);
        
    // 3. Insert it into the span element
    document.getElementById('current-date').textContent = formattedDate;

// Initialize empty UI
updateUI();