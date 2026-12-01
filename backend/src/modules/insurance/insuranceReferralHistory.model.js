const { DataTypes } = require('sequelize');
const sequelize = require('../../config/database');
module.exports = sequelize.define('InsuranceReferralHistory', {
  id:{type:DataTypes.UUID,defaultValue:DataTypes.UUIDV4,primaryKey:true},referralId:{type:DataTypes.UUID,allowNull:false,field:'referral_id'},
  previousStatus:{type:DataTypes.STRING(32),field:'previous_status'},newStatus:{type:DataTypes.STRING(32),allowNull:false,field:'new_status'},
  changedBy:{type:DataTypes.UUID,field:'changed_by'},changedAt:{type:DataTypes.DATE,allowNull:false,field:'changed_at'},
  administrativeNote:{type:DataTypes.TEXT,field:'administrative_note'},
},{tableName:'insurance_referral_history',timestamps:false,underscored:true});
