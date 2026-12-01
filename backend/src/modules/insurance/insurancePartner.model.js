const { DataTypes } = require('sequelize');
const sequelize = require('../../config/database');
module.exports = sequelize.define('InsurancePartner', {
  id:{type:DataTypes.UUID,defaultValue:DataTypes.UUIDV4,primaryKey:true},
  societyId:{type:DataTypes.UUID,allowNull:false,field:'society_id'},
  name:{type:DataTypes.STRING(200),allowNull:false},
  partnerType:{type:DataTypes.STRING(16),allowNull:false,field:'partner_type'},
  contactPersonName:{type:DataTypes.STRING(160),field:'contact_person_name'},
  officialEmail:{type:DataTypes.STRING(255),field:'official_email'},
  officialPhone:{type:DataTypes.STRING(32),field:'official_phone'},
  website:{type:DataTypes.TEXT},
  providerLogoUrl:{type:DataTypes.TEXT,field:'provider_logo_url'},
  categories:{type:DataTypes.ARRAY(DataTypes.TEXT),allowNull:false,defaultValue:[],field:'categories'},
  verificationStatus:{type:DataTypes.STRING(16),allowNull:false,defaultValue:'PENDING',field:'verification_status'},
  isActive:{type:DataTypes.BOOLEAN,allowNull:false,defaultValue:true,field:'is_active'},
  disclosureText:{type:DataTypes.TEXT,allowNull:false,defaultValue:'',field:'disclosure_text'},
  commissionDisclosure:{type:DataTypes.TEXT,field:'commission_disclosure'},
  createdBy:{type:DataTypes.UUID,field:'created_by'},
  createdAt:{type:DataTypes.DATE,allowNull:false,field:'created_at'},
  updatedAt:{type:DataTypes.DATE,allowNull:false,field:'updated_at'},
},{tableName:'insurance_partners',timestamps:true,underscored:true});
