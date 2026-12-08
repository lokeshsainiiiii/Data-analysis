import { UploadedDatasetFile } from '../types/insight';

// Deliberately messy Google Ads + Shopify Orders demo dataset with:
// - Title rows at rows 1 & 2 (real header on row 3)
// - Duplicate order_ids
// - Mixed date formats (YYYY-MM-DD, DD/MM/YYYY, Mon DD, YYYY)
// - Currency symbols & thousands separators (₹1,420.50, $640.00)
// - Leading/trailing whitespace & inconsistent casing in channel
// - Missing spend values (NULL / empty)
// - Extreme IQR outliers in roas_value (e.g. 95.00x)
// - A clear March 18 revenue dip (-38%) for anomaly & Q&A verification
// - Hindi / Unicode campaign & city strings

const ORDERS_Q4_GRID: string[][] = [
  ['InsightAI Sample Export — Q1 2025 Ecommerce & Marketing Performance', '', '', '', '', '', '', '', '', ''],
  ['Generated from Shopify Orders + Google Ads + Meta Ads', '', '', '', '', '', '', '', '', ''],
  ['order_id', 'date_utc', 'channel', 'campaign_name', 'product_name', 'customer_id', 'spend', 'revenue', 'clicks', 'impressions'],
  ['ORD-90401', '2025-03-01', '  meta ads ', 'Spring_Sale_Retargeting', 'Festive Kurta Set', 'CUST-88401', '₹1,240.00', '₹6,200.00', '412', '14200'],
  ['ORD-90402', '02/03/2025', 'GOOGLE SEARCH', 'Brand_Search_Exact', 'Cotton Linen Shirt', 'CUST-88402', '$420.00', '$2,680.00', '318', '6400'],
  ['ORD-90403', '2025-03-03', 'Meta Ads', 'Lookalike_Top1_US', 'Handloom Saree', 'CUST-88403', '₹1,850.50', '₹6,420.00', '540', '21000'],
  ['ORD-90404', 'Mar 04, 2025', 'TikTok', 'Diwali_Festive_सर्च', 'Silk Dupatta', 'CUST-88404', '₹680.00', '₹2,180.00', '260', '18400'],
  ['ORD-90405', '2025-03-05', 'Google Search', 'Brand_Search_Exact', 'Cotton Linen Shirt', 'CUST-88405', '$510.00', '$3,260.00', '385', '7200'],
  ['ORD-90406', '06/03/2025', '  meta ads', 'Spring_Sale_Retargeting', 'Festive Kurta Set', 'CUST-88406', '₹1,120.00', '₹5,540.00', '390', '13100'],
  ['ORD-90407', '2025-03-07', 'Meta Ads', 'Broad_Video_Test_04', 'Denim Jacket', 'CUST-88407', '₹1,450.00', '₹1,720.00', '165', '24500'],
  ['ORD-90408', '2025-03-08', 'Pinterest', 'Visual_Home_Decor', 'Brass Lamp', 'CUST-88408', '₹490.00', '₹1,040.00', '110', '9800'],
  ['ORD-90409', 'Mar 09, 2025', 'Google Search', 'PMax_Holiday_US', 'Festive Kurta Set', 'CUST-88409', '$890.00', '$4,450.00', '512', '12800'],
  ['ORD-90410', '2025-03-10', 'Meta Ads', 'Lookalike_Top1_US', 'Handloom Saree', 'CUST-88410', '₹1,790.00', '₹6,120.00', '480', '19600'],
  ['ORD-90411', '11/03/2025', 'TikTok', 'Creator_Collab_Jaipur', 'Silk Dupatta', 'CUST-88411', '₹720.00', '₹2,340.00', '290', '19200'],
  ['ORD-90412', '2025-03-12', 'Meta Ads', 'Spring_Sale_Retargeting', 'Festive Kurta Set', 'CUST-88412', '', '₹4,180.00', '340', '11500'],
  ['ORD-90413', '2025-03-13', 'Google Search', 'Brand_Search_Exact', 'Cotton Linen Shirt', 'CUST-88413', '$480.00', '$3,090.00', '360', '6900'],
  ['ORD-90414', 'Mar 14, 2025', '  google search ', 'PMax_Holiday_US', 'Handloom Saree', 'CUST-88414', '₹940.00', '₹4,890.00', '445', '11200'],
  ['ORD-90415', '2025-03-14', 'Google Search', 'Brand_Search_Exact', 'Cotton Linen Shirt', 'CUST-88415', '$320.50', '$2,070.00', '215', '4300'],
  ['ORD-90415', '2025-03-14', 'Google Search', 'Brand_Search_Exact', 'Cotton Linen Shirt', 'CUST-88415', '$320.50', '$2,070.00', '215', '4300'],
  ['ORD-90416', '15/03/2025', 'Meta Ads', 'Lookalike_Top1_US', 'Festive Kurta Set', 'CUST-88416', '₹1,620.00', '₹5,640.00', '460', '18900'],
  ['ORD-90417', '2025-03-16', 'Meta Ads', 'Spring_Sale_Retargeting', 'Handloom Saree', 'CUST-88417', '₹1,310.00', '₹6,490.00', '425', '14100'],
  ['ORD-90418', '2025-03-17', 'Google Search', 'PMax_Holiday_US', 'Festive Kurta Set', 'CUST-88418', '₹980.00', '₹5,080.00', '470', '11800'],
  ['ORD-90419', '2025-03-17', 'Instagram', 'Influencer_Story_02', 'Silk Dupatta', 'CUST-88419', '$12.00', '$1,140.00', '88', '3200'],
  ['ORD-90420', '2025-03-18', 'Meta Ads', 'Spring_Sale_Retargeting', 'Festive Kurta Set', 'CUST-88420', '₹1,380.00', '₹1,420.00', '195', '13800'],
  ['ORD-90421', '2025-03-18', 'Google Search', 'Brand_Search_Exact', 'Cotton Linen Shirt', 'CUST-88421', '₹520.00', '₹910.00', '140', '6800'],
  ['ORD-90422', '2025-03-19', 'Meta Ads', 'Spring_Sale_Retargeting', 'Festive Kurta Set', 'CUST-88422', '₹1,290.00', '₹6,380.00', '438', '14400'],
  ['ORD-90423', '20/03/2025', 'Google Search', 'Brand_Search_Exact', 'Cotton Linen Shirt', 'CUST-88423', '$460.00', '$2,980.00', '355', '7100'],
  ['ORD-90424', '2025-03-21', 'Meta Ads', 'Lookalike_Top1_US', 'Handloom Saree', 'CUST-88424', '', '₹5,910.00', '472', '19100'],
  ['ORD-90425', 'Mar 22, 2025', 'TikTok', 'Diwali_Festive_सर्च', 'Silk Dupatta', 'CUST-88425', '₹710.00', '₹2,310.00', '275', '18900'],
  ['ORD-90426', '2025-03-23', 'Meta Ads', 'Broad_Video_Test_04', 'Denim Jacket', 'CUST-88426', '₹1,510.00', '₹1,780.00', '172', '25200'],
  ['ORD-90427', '2025-03-24', 'Google Search', 'PMax_Holiday_US', 'Festive Kurta Set', 'CUST-88427', '₹960.00', '₹4,980.00', '462', '11400'],
  ['ORD-90428', '25/03/2025', 'Pinterest', 'Visual_Home_Decor', 'Brass Lamp', 'CUST-88428', '₹510.00', '₹1,090.00', '118', '9900'],
  ['ORD-90429', '2025-03-26', 'Meta Ads', 'Spring_Sale_Retargeting', 'Handloom Saree', 'CUST-88429', '₹1,350.00', '₹6,720.00', '451', '14900'],
  ['ORD-90429', '2025-03-26', 'Meta Ads', 'Spring_Sale_Retargeting', 'Handloom Saree', 'CUST-88429', '₹1,350.00', '₹6,720.00', '451', '14900'],
  ['ORD-90430', '2025-03-27', 'Google Search', 'Brand_Search_Exact', 'Cotton Linen Shirt', 'CUST-88430', '$495.00', '$3,190.00', '374', '7300'],
  ['ORD-90431', 'Mar 28, 2025', 'Meta Ads', 'Lookalike_Top1_US', 'Festive Kurta Set', 'CUST-88431', '₹1,740.00', '₹6,050.00', '495', '20400'],
  ['ORD-90432', '2025-03-29', 'Google Search', 'PMax_Holiday_US', 'Handloom Saree', 'CUST-88432', '₹1,010.00', '₹5,290.00', '488', '12100'],
  ['ORD-90433', '2025-03-29', 'Instagram', 'Influencer_Story_02', 'Silk Dupatta', 'CUST-88433', '$15.00', '$1,520.00', '94', '3600'],
  ['ORD-90434', '30/03/2025', 'Meta Ads', 'Spring_Sale_Retargeting', 'Festive Kurta Set', 'CUST-88434', '₹1,410.00', '₹7,040.00', '468', '15300'],
  ['ORD-90435', '2025-03-30', 'Google Search', 'Brand_Search_Exact', 'Cotton Linen Shirt', 'CUST-88435', '', '₹3,340.00', '392', '7600'],
  ['ORD-90436', '2025-03-31', 'TikTok', 'Creator_Collab_Jaipur', 'Silk Dupatta', 'CUST-88436', '₹690.00', '₹2,280.00', '281', '19100'],
  ['ORD-90437', '2025-03-31', 'Meta Ads', 'Broad_Video_Test_04', 'Denim Jacket', 'CUST-88437', '₹1,480.00', '₹1,750.00', '168', '24800'],
];

const AD_SPEND_RAW_GRID: string[][] = [
  ['campaign_name', 'channel', 'budget_allocated', 'days_active', 'avg_cpc'],
  ['Brand_Search_Exact', 'Google Search', '₹5,000.00', '31', '₹11.20'],
  ['Spring_Sale_Retargeting', 'Meta Ads', '₹9,500.00', '31', '₹18.40'],
  ['Lookalike_Top1_US', 'Meta Ads', '₹8,000.00', '31', '₹24.10'],
  ['PMax_Holiday_US', 'Google Search', '₹6,000.00', '31', '₹14.60'],
  ['Broad_Video_Test_04', 'Meta Ads', '₹4,500.00', '31', '₹31.80'],
  ['Diwali_Festive_सर्च', 'TikTok', '₹2,500.00', '28', '₹12.90'],
];

const CUSTOMERS_MASTER_GRID: string[][] = [
  ['customer_id', 'city', 'segment', 'lifetime_orders', 'ltv'],
  ['CUST-88401', 'Mumbai', 'Repeat VIP', '4', '₹18,400'],
  ['CUST-88402', 'Bengaluru', 'New Buyer', '1', '₹2,680'],
  ['CUST-88403', 'Jaipur (जयपुर)', 'Repeat VIP', '3', '₹14,900'],
  ['CUST-88404', 'Delhi', 'New Buyer', '1', '₹2,180'],
  ['CUST-88405', 'Pune', 'Returning', '2', '₹6,850'],
];

export function createDemoDatasetFile(): UploadedDatasetFile {
  return {
    id: 'demo_q1_2025',
    fileName: 'shopify_ads_q1_2025.xlsx',
    fileSize: 4404019,
    fileType: 'demo',
    activeSheetIndex: 0,
    headerRowOverride: 3,
    sourceType: 'Google Ads',
    sheets: [
      {
        name: 'Orders_Q4',
        rawGrid: ORDERS_Q4_GRID,
        detectedHeaderRow: 3,
        mergedCellCount: 2,
      },
      {
        name: 'Ad_Spend_Raw',
        rawGrid: AD_SPEND_RAW_GRID,
        detectedHeaderRow: 1,
        mergedCellCount: 0,
      },
      {
        name: 'Customers_Master',
        rawGrid: CUSTOMERS_MASTER_GRID,
        detectedHeaderRow: 1,
        mergedCellCount: 0,
      },
    ],
  };
}
