const { DataTypes } = require('sequelize');
const sequelize = require('../../config/database');
module.exports = sequelize.define('InsuranceOffer', {
  id:{type:DataTypes.UUID,defaultValue:DataTypes.UUIDV4,primaryKey:true},
  societyId:{type:DataTypes.UUID,allowNull:false,field:'society_id'},
  partnerId:{type:DataTypes.UUID,allowNull:false,field:'partner_id'},
  title:{type:DataTypes.STRING(200),allowNull:false}, description:{type:DataTypes.TEXT,allowNull:false},
  insuranceCategory:{type:DataTypes.STRING(80),allowNull:false,field:'insurance_category'},
  coverageDetails:{type:DataTypes.TEXT,allowNull:false,defaultValue:'',field:'coverage_details'},
  benefits:{type:DataTypes.TEXT,allowNull:false,defaultValue:''},
  eligibilityCriteria:{type:DataTypes.TEXT,allowNull:false,defaultValue:'',field:'eligibility_criteria'},
  exclusions:{type:DataTypes.TEXT,allowNull:false,defaultValue:''}, pricingDetails:{type:DataTypes.TEXT,field:'pricing_details'},
  pricingVerified:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false,field:'pricing_verified'},
  discountDetails:{type:DataTypes.TEXT,field:'discount_details'}, discountVerified:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:false,field:'discount_verified'}, policyTerm:{type:DataTypes.TEXT,field:'policy_term'},
  startDate:{type:DataTypes.DATE,allowNull:false,field:'start_date'}, expiryDate:{type:DataTypes.DATE,allowNull:false,field:'expiry_date'},
  policyDocumentUrl:{type:DataTypes.TEXT,field:'policy_document_url'}, termsAndConditions:{type:DataTypes.TEXT,allowNull:false,defaultValue:'',field:'terms_and_conditions'},
  residentDisclosure:{type:DataTypes.TEXT,allowNull:false,defaultValue:'',field:'resident_disclosure'},
  status:{type:DataTypes.STRING(16),allowNull:false,defaultValue:'DRAFT'}, createdBy:{type:DataTypes.UUID,field:'created_by'},
  createdAt:{type:DataTypes.DATE,allowNull:false,field:'created_at'},updatedAt:{type:DataTypes.DATE,allowNull:false,field:'updated_at'},
},{tableName:'insurance_offers',timestamps:true,underscored:true});
